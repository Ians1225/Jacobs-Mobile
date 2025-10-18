-- Grant full access to the EMPLIST database for the 'sa' user

-- Make sure we're using the EMPLIST database
USE EMPLIST;

-- Grant db_owner role to 'sa' user (gives full control over the database)
EXEC sp_addrolemember 'db_owner', 'sa';

-- Alternatively, grant all database-level permissions explicitly
GRANT ALTER ON DATABASE::EMPLIST TO sa;
GRANT CONTROL ON DATABASE::EMPLIST TO sa;
GRANT VIEW DEFINITION ON DATABASE::EMPLIST TO sa;
GRANT REFERENCES ON DATABASE::EMPLIST TO sa;

PRINT 'Full access granted to sa user on EMPLIST database';
