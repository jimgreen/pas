param(
    [string]$Python = "",
    [ValidateSet("streamable-http", "sse", "stdio")]
    [string]$Transport = "streamable-http",
    [string]$BindHost = "",
    [int]$Port = 0,
    [string]$BaseUrl = "",
    [string]$Config = "",
    [string]$Workspace = "",
    [string]$Runtime = "",
    [string]$Scene = "",
    [switch]$Foreground
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

# 优先使用本地虚拟环境 Python，缺失时回退系统 python
if (-not $Python) {
    $VenvPy = Join-Path $Root ".venv\Scripts\python.exe"
    if (Test-Path -LiteralPath $VenvPy) {
        $Python = $VenvPy
    } else {
        $Python = "python"
    }
}
$PythonExe = (Get-Command $Python -ErrorAction Stop).Source

$RunArgs = @("-X", "utf8", "-m", "pas.mcp_server", "--transport", $Transport)
if ($BaseUrl) { $RunArgs += @("--base-url", $BaseUrl) }
if ($Config) { $RunArgs += @("--config", $Config) }
if ($Workspace) { $RunArgs += @("--workspace", $Workspace) }
if ($Runtime) { $RunArgs += @("--runtime", $Runtime) }
if ($Scene) { $RunArgs += @("--scene", $Scene) }

# stdio 模式严禁转后台，且严禁向 stdout 打印任何干扰 JSON-RPC 通信的文本
if ($Transport -eq "stdio") {
    Push-Location $Root
    try {
        & $PythonExe @RunArgs
        exit $LASTEXITCODE
    } finally {
        Pop-Location
    }
}

# HTTP/SSE 模式未显式指定主机/端口时，从 pas.config 读取默认值
if (-not $BindHost -or $Port -le 0) {
    $cfgJson = & $PythonExe -X utf8 -c "import json, sys; sys.path.insert(0, r'$Root'); from pas.config import get_host, get_port; print(json.dumps({'host': get_host(), 'port': get_port('mcp')}))"
    if ($LASTEXITCODE -eq 0 -and $cfgJson) {
        $cfg = $cfgJson | ConvertFrom-Json
        if (-not $BindHost) { $BindHost = [string]$cfg.host }
        if ($Port -le 0) { $Port = [int]$cfg.port }
    } else {
        if (-not $BindHost) { $BindHost = "127.0.0.1" }
        if ($Port -le 0) { $Port = 18745 }
    }
}

$ProbeHost = if ($BindHost -in @("0.0.0.0", "::", "[::]")) { "127.0.0.1" } else { $BindHost }
$EndpointUrl = "http://$ProbeHost`:$Port/mcp"
$RunArgs += @("--host", $BindHost, "--port", "$Port")

$listener = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
if ($listener.Count -gt 0) {
    $existing = Get-CimInstance Win32_Process -Filter ("ProcessId=" + $listener[0].OwningProcess) -ErrorAction SilentlyContinue
    if ($existing -and $existing.CommandLine -like "*pas.mcp_server*") {
        Write-Host "PAS MCP 服务已在运行: $EndpointUrl (PID=$($existing.ProcessId))"
        exit 0
    }
    throw "端口 $Port 已被其他服务占用"
}

if ($Foreground) {
    $RunArgs += "--foreground"
    Write-Host "正在前台启动 PAS MCP 服务 ($Transport): $EndpointUrl (Ctrl+C 停止)"
} else {
    $RunArgs += "--daemon"
}

Push-Location $Root
try {
    & $PythonExe @RunArgs
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
