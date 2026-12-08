$ErrorActionPreference = "Stop"

$backendDirectory = Split-Path -Parent $PSScriptRoot
$backupScript = Join-Path $PSScriptRoot "backup-database.js"
$backupConfig = Join-Path $backendDirectory ".backup.env"
$taskName = "JeansKadoniaDailyBackup"

if (-not (Test-Path -LiteralPath $backupScript)) {
  throw "No se encontró el script de respaldo."
}
if (-not (Test-Path -LiteralPath $backupConfig)) {
  throw "No se encontró backend/.backup.env. Configura primero las credenciales de respaldo."
}
$node = (Get-Command node.exe -ErrorAction Stop).Source
$identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction `
  -Execute $node `
  -Argument ('"{0}"' -f $backupScript) `
  -WorkingDirectory $backendDirectory
$trigger = New-ScheduledTaskTrigger -Daily -At "2:00AM"
$settings = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -ExecutionTimeLimit (New-TimeSpan -Hours 1) `
  -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal `
  -UserId $identity `
  -LogonType S4U `
  -RunLevel Limited

Register-ScheduledTask `
  -TaskName $taskName `
  -Action $action `
  -Trigger $trigger `
  -Settings $settings `
  -Principal $principal `
  -Description "Copia diaria comprimida de la base Jeans Kadonia con retencion de 30 dias." `
  -ErrorAction Stop `
  -Force |
  Out-Null

$task = Get-ScheduledTask -TaskName $taskName
Write-Output "Tarea $($task.TaskName) registrada o actualizada para ejecutarse diariamente a las 02:00."
