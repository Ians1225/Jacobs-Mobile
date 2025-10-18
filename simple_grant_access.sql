-- Simple approach to grant sa access
USE EMPLIST;

-- Direct approach - grant specific permissions
GRANT ALTER ANY DATABASE TO [sa];
GRANT CONTROL ON SCHEMA::dbo TO [sa];
GRANT SELECT ON SCHEMA::dbo TO [sa];
GRANT INSERT ON SCHEMA::dbo TO [sa];
GRANT UPDATE ON SCHEMA::dbo TO [sa];
GRANT DELETE ON SCHEMA::dbo TO [sa];
GRANT EXECUTE ON SCHEMA::dbo TO [sa];

-- Grant connect to the database
GRANT CONNECT TO [sa];

PRINT 'Access granted to sa on EMPLIST database';
