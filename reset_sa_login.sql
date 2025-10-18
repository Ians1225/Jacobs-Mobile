-- Complete reset of sa login and permissions
-- Run this as a sysadmin user (Windows Authentication recommended)

-- Connect to master database
USE master;

-- Drop existing databases if using sa access to reset everything
-- (Comment these out if you want to keep existing data)
-- DROP DATABASE IF EXISTS EMPLIST;
-- DROP DATABASE IF EXISTS SimCards;
-- DROP DATABASE IF EXISTS MobilTNA;
-- DROP DATABASE IF EXISTS SQLUSERS;

-- Drop the sa login if it exists (it normally can't be dropped in SQL Server)
-- Trying to recreate sa user (this may fail as sa is a special user)
IF EXISTS (SELECT * FROM sys.server_principals WHERE name = 'sa')
BEGIN
    -- Enable sa if disabled
    ALTER LOGIN [sa] ENABLE;

    -- Reset password
    ALTER LOGIN [sa] WITH PASSWORD = 'Pass@word10';

    PRINT 'sa login reset to password: Pass@word10';
END
ELSE
BEGIN
    PRINT 'sa login does not exist at server level - this is unusual';
END

-- Ensure sa has sysadmin role
EXEC sp_addsrvrolemember @loginame = 'sa', @rolename = 'sysadmin';

-- Create the databases if they don't exist
IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'SQLUSERS')
BEGIN
    CREATE DATABASE SQLUSERS;
    PRINT 'SQLUSERS database created';
END

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'EMPLIST')
BEGIN
    CREATE DATABASE EMPLIST;
    PRINT 'EMPLIST database created';
END

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'SimCards')
BEGIN
    CREATE DATABASE SimCards;
    PRINT 'SimCards database created';
END

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'MobilTNA')
BEGIN
    CREATE DATABASE MobilTNA;
    PRINT 'MobilTNA database created';
END

-- Switch to each database and grant permissions
-- EMPLIST Database
USE EMPLIST;
-- (sa has full sysadmin permissions so will have access to all DBs)

-- SimCards Database
USE SimCards;
-- (sa has full sysadmin permissions so will have access to all DBs)

-- MobilTNA Database
USE MobilTNA;
-- (sa has full sysadmin permissions so will have access to all DBs)

-- Switch back to master
USE master;

PRINT '==================================';
PRINT 'sa login reset completed!';
PRINT 'Login: sa';
PRINT 'Password: Pass@word10';
PRINT 'Access to all databases: EMPLIST, SimCards, MobilTNA, SQLUSERS';
PRINT '==================================';
PRINT '';
PRINT 'NOTE: If you get permission errors, you need to run this script';
PRINT 'while logged in to SQL Server Management Studio with Windows Authentication';
PRINT 'as an administrator account.';
