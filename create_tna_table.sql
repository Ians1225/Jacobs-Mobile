-- Create TNA (Time & Attendance) table
USE SimCards;
GO

IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='TNA' AND xtype='U')
BEGIN
    CREATE TABLE TNA (
        ID INT IDENTITY(1,1) PRIMARY KEY,
        CellNo NVARCHAR(20) NOT NULL,
        RegUser NVARCHAR(100) NOT NULL,
        Action NVARCHAR(10) NOT NULL CHECK (Action IN ('in', 'out')),
        Latitude DECIMAL(10,8) NULL,
        Longitude DECIMAL(11,8) NULL,
        Timestamp DATETIME NOT NULL DEFAULT GETDATE(),
        CreatedAt DATETIME DEFAULT GETDATE()
    );

    -- Create index on CellNo for faster lookups
    CREATE INDEX IX_TNA_CellNo ON TNA(CellNo);

    -- Create index on Timestamp for reporting
    CREATE INDEX IX_TNA_Timestamp ON TNA(Timestamp);

    PRINT 'TNA table created successfully';
END
ELSE
BEGIN
    PRINT 'TNA table already exists';
END
GO
