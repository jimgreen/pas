param(
    [string]$Python = "",
    [string]$BindHost = "",
    [int]$Port = 0,
    [string]$Workspace = "",
    [string]$Runtime = "",
    [string]$Scene = "",
    [switch]$Http,
    [switch]$Foreground
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not $Python) {
    $VenvPy = Join-Path $Root ".venv\Scripts\python.exe"
    if (Test-Path -LiteralPath $VenvPy) {
        $Python = $VenvPy
    } else {
        $Python = "python"
    }
}

# 未显式指定主机/端口时统一从 config.py 读取默认值
if (-not $BindHost -or $Port -le 0) {
    $cfgJson = & $Python -X utf8 -c "import json, sys; sys.path.insert(0, r'$Root'); from pas.config import get_host, get_port; print(json.dumps({'host': get_host(), 'port': get_port('web')}))"
    if ($LASTEXITCODE -eq 0 -and $cfgJson) {
        $cfg = $cfgJson | ConvertFrom-Json
        if (-not $BindHost) { $BindHost = [string]$cfg.host }
        if ($Port -le 0) { $Port = [int]$cfg.port }
    } else {
        if (-not $BindHost) { $BindHost = "127.0.0.1" }
        if ($Port -le 0) { $Port = 8091 }
    }
}

$ProbeHost = if ($BindHost -in @("0.0.0.0", "::", "[::]")) { "127.0.0.1" } else { $BindHost }
$LogDir = Join-Path $Root "log"
if (-not (Test-Path -LiteralPath $LogDir)) {
    New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
}
$PidFile = Join-Path $LogDir "pas_web.pid"

function Test-PasPortOpen {
    param([string]$TargetHost, [int]$TargetPort)
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $iar = $client.BeginConnect($TargetHost, $TargetPort, $null, $null)
        if ($iar.AsyncWaitHandle.WaitOne(500, $false)) {
            $client.EndConnect($iar)
            $client.Close()
            return $true
        }
        $client.Close()
    } catch {}
    return $false
}

$listener = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
if ($listener.Count -gt 0) {
    $existing = Get-CimInstance Win32_Process -Filter ("ProcessId=" + $listener[0].OwningProcess) -ErrorAction SilentlyContinue
    if ($existing -and $existing.CommandLine -like "*pas.webapp*") {
        Set-Content -LiteralPath $PidFile -Value "$($existing.ProcessId)" -Encoding Ascii
        Write-Host "PAS Web 服务已在运行: http(s)://$ProbeHost`:$Port/ (PID=$($existing.ProcessId))"
        exit 0
    }
    throw "端口 $Port 已被其他服务占用"
}

$baseArgs = @("-X", "utf8", "-m", "pas.webapp", "--foreground", "--host", $BindHost, "--port", "$Port")
if ($Workspace) { $baseArgs += @("--workspace", $Workspace) }
if ($Runtime) { $baseArgs += @("--runtime", $Runtime) }
if ($Scene) { $baseArgs += @("--scene", $Scene) }
if ($Http) { $baseArgs += "--http" }

if ($Foreground) {
    Write-Host "正在前台启动 PAS Web 服务: $ProbeHost`:$Port (Ctrl+C 停止)"
    Push-Location $Root
    try {
        & $Python @baseArgs
        exit $LASTEXITCODE
    } finally {
        Pop-Location
    }
}

$OutLog = Join-Path $LogDir "pas_web.stdout.log"
$ErrLog = Join-Path $LogDir "pas_web.stderr.log"

$proc = Start-Process -FilePath $Python `
    -ArgumentList $baseArgs `
    -WorkingDirectory $Root `
    -WindowStyle Hidden `
    -RedirectStandardOutput $OutLog `
    -RedirectStandardError $ErrLog `
    -PassThru

for ($i = 0; $i -lt 50; $i++) {
    Start-Sleep -Milliseconds 300
    if ($proc.HasExited) {
        $errText = if (Test-Path -LiteralPath $ErrLog) { Get-Content -LiteralPath $ErrLog -Raw -ErrorAction SilentlyContinue } else { "" }
        throw "PAS Web 服务启动失败 (退出码 $($proc.ExitCode)): $errText"
    }
    if (Test-PasPortOpen -TargetHost $ProbeHost -TargetPort $Port) {
        Set-Content -LiteralPath $PidFile -Value "$($proc.Id)" -Encoding Ascii
        Write-Host "PAS Web 服务启动成功: $ProbeHost`:$Port (PID=$($proc.Id)，已脱离后台运行)"
        Write-Host "日志: $OutLog"
        exit 0
    }
}

if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
throw "PAS Web 服务启动超时，请检查日志: $ErrLog"
