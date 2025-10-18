-- Fix sa user access to EMPLIST database

-- Make sure we're using the EMPLIST database
USE EMPLIST;

-- Check if user exists first
IF NOT EXISTS (SELECT * FROM sys.database_principals WHERE name = 'sa')
BEGIN
    -- Create user if it doesn't exist
    CREATE USER [sa] FOR LOGIN [sa];
    PRINT 'User sa created in EMPLIST database';
END
ELSE
BEGIN
    PRINT 'User sa already exists in EMPLIST database';
END

-- Grant full database owner role
EXEC sp_addrolemember N'db_owner', N'sa';

PRINT 'Full access granted to sa user on EMPLIST database';
