-- Create MobliFuel database table for fuel logging
USE MobilTNA;
GO

IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='MobliFuel' AND xtype='U')
BEGIN
    CREATE TABLE MobliFuel (
        ID INT IDENTITY(1,1) PRIMARY KEY,
        FleetNo NVARCHAR(50),
        CellNo NVARCHAR(20) NOT NULL,
        RegUser NVARCHAR(100) NOT NULL,
        EmployeeSurname NVARCHAR(50), -- Added: Surname from employee table
        EmployeeCode NVARCHAR(20),    -- Added: Employee code from employee table
        Time DATETIME NOT NULL DEFAULT GETDATE(),
        Date DATE NOT NULL DEFAULT CAST(GETDATE() AS DATE),
        Location NVARCHAR(255),
        PumpPhoto NVARCHAR(500), -- Path to pump photo file
        RegPhoto NVARCHAR(500), -- Path to registration photo file
        CreatedAt DATETIME DEFAULT GETDATE(),
        UpdatedAt DATETIME DEFAULT GETDATE()
    );

    -- Create index on CellNo for faster lookups
    CREATE INDEX IX_MobliFuel_CellNo ON MobliFuel(CellNo);

    -- Create index on Date for reporting
    CREATE INDEX IX_MobliFuel_Date ON MobliFuel(Date);

    PRINT 'MobliFuel table created successfully';
END
ELSE
BEGIN
    PRINT 'MobliFuel table already exists';
END
GO

-- Create FUELPHOTOS directory if it doesn't exist
-- This will be handled by the application code
