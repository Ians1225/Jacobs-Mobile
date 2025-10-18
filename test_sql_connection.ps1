# PowerShell script to test SQL Server connectivity
$server = "JTDEV\DEVSQL"
$port = "4800"
$database = "SQLUSERS"
$user = "sa"
$password = "Pass@word10"

Write-Host "Testing SQL Server connection..."
Write-Host "Server: $server, Port: $port, Database: $database, User: $user"
Write-Host "---"

try {
    $connString = "Server=$server,$port;Database=$database;User Id=$user;Password=$password;TrustServerCertificate=True;"
    $conn = New-Object System.Data.SqlClient.SqlConnection $connString
    $conn.Open()
    Write-Host "✅ Connection to SQLUSERS successful!"

    # Test cross-database access
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = "SELECT COUNT(*) as EmplistCount FROM EMPLIST.dbo.EMPLIST"
    $result = $cmd.ExecuteScalar()
    Write-Host "✅ Cross-database access to EMPLIST works! Row count: $result"

    $cmd.CommandText = "SELECT COUNT(*) as SimcardCount FROM SimCards.dbo.SimCards"
    $result = $cmd.ExecuteScalar()
    Write-Host "✅ Cross-database access to SimCards works! Row count: $result"

    $cmd.CommandText = "SELECT COUNT(*) as TnaCount FROM MobilTNA.dbo.EXTTNA"
    $result = $cmd.ExecuteScalar()
    Write-Host "✅ Cross-database access to MobilTNA works! Row count: $result"

    $conn.Close()
    Write-Host "✅ All tests passed! SQL connectivity is working."
} catch {
    Write-Host "❌ Connection or query failed: $($_.Exception.Message)"
}
