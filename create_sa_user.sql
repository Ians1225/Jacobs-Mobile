-- Create the 'sa' user in the EMPLIST database if it doesn't exist and grant permissions

-- Make sure we're using the EMPLIST database
USE EMPLIST;

-- Create user for the 'sa' login in the EMPLIST database (if it doesn't already exist)
-- The 'sa' login should already exist at server level, this creates the database user
IF NOT EXISTS (SELECT * FROM sys.database_principals WHERE name = 'sa')
BEGIN
    CREATE USER [sa] FOR LOGIN [sa];
    PRINT 'User sa created in EMPLIST database';
END
ELSE
BEGIN
    PRINT 'User sa already exists in EMPLIST database';
END

-- Grant db_owner role to 'sa' user (gives full control over the database)
EXEC sp_addrolemember 'db_owner', 'sa';

-- Alternatively, grant all database-level permissions explicitly
GRANT ALTER ON DATABASE::EMPLIST TO sa;
GRANT CONTROL ON DATABASE::EMPLIST TO sa;
GRANT VIEW DEFINITION ON DATABASE::EMPLIST TO sa;
GRANT REFERENCES ON DATABASE::EMPLIST TO sa;

PRINT 'Full access granted to sa user on EMPLIST database';
