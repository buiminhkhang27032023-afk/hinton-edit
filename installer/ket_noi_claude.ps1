# Ket noi Hinton Edit voi Claude Desktop (MCP) - them muc "hinton-edit" vao cau hinh Claude Desktop (co sao luu .bak)
$ErrorActionPreference = "Continue"
if (Test-Path "E:\HintonEdit") { $App = "E:\HintonEdit" } else { $App = Join-Path $env:LOCALAPPDATA "HintonEdit" }
$Cfg = Join-Path $env:APPDATA "Claude\claude_desktop_config.json"
New-Item -ItemType Directory -Force -Path (Split-Path $Cfg) | Out-Null
$j = [pscustomobject]@{}
if (Test-Path $Cfg) {
  Copy-Item $Cfg "$Cfg.bak" -Force
  try { $raw = Get-Content $Cfg -Raw; if ($raw.Trim()) { $j = $raw | ConvertFrom-Json } } catch { Write-Host "File cau hinh cu loi, tao moi (da sao luu .bak)"; $j = [pscustomobject]@{} }
}
if (-not ($j.PSObject.Properties.Name -contains "mcpServers")) { $j | Add-Member -NotePropertyName mcpServers -NotePropertyValue ([pscustomobject]@{}) }
$srv = [pscustomobject]@{ command = (Join-Path $App ".venv\Scripts\python.exe"); args = @((Join-Path $App "mcp_server\server.py")) }
$j.mcpServers | Add-Member -Force -NotePropertyName "hinton-edit" -NotePropertyValue $srv
$json = $j | ConvertTo-Json -Depth 20
[IO.File]::WriteAllText($Cfg, $json, (New-Object System.Text.UTF8Encoding $false))
Write-Host "Da ket noi Hinton Edit voi Claude Desktop." -ForegroundColor Green
Write-Host "Thoat han Claude Desktop (ca o khay he thong) roi mo lai de thay cong cu 'hinton-edit'."
Start-Sleep -Seconds 4
