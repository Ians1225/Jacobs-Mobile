@echo off
for /f %%i in ('powershell -command "Get-Date -Format yyyy-MM-ddTHH-mm-ss"') do set timestamp=%%i
set dest=backups\full_backup_%timestamp%
mkdir %dest%
robocopy . %dest% /E /XD backups /R:0 /W:0
