-- Connect to master to check/create sa login
USE master;

-- Check if sa login exists and has correct password
ALTER LOGIN [sa] WITH PASSWORD = 'Pass@word10';

PRINT 'sa login password set';

-- Switch to EMPLIST database
USE EMPLIST;

-- Create database user for sa (may already exist)
BEGIN TRY
    CREATE USER [sa] FOR LOGIN [sa];
    PRINT 'Database user sa created';
END TRY
BEGIN CATCH
    -- If user already exists, continue
    PRINT 'Database user sa may already exist, continuing...';
END CATCH

-- Grant sysadmin role at server level (if possible)
-- If this fails, you'll need to do this through SQL Server Management Studio as an admin

PRINT 'Run this command as sysadmin in SSMS if grants fail:';
PRINT 'EXEC sp_addsrvrolemember @loginame = ''sa'', @rolename = ''sysadmin'';
