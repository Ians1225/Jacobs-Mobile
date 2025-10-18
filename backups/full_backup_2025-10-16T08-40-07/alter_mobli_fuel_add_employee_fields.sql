-- Add employee surname and employee code columns to existing MobliFuel table
USE MobilTNA;
GO

-- Add new columns if they don't exist
IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'MobliFuel' AND COLUMN_NAME = 'EmployeeSurname')
BEGIN
    ALTER TABLE MobliFuel ADD EmployeeSurname NVARCHAR(50);
    PRINT 'Added EmployeeSurname column';
END

IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'MobliFuel' AND COLUMN_NAME = 'EmployeeCode')
BEGIN
    ALTER TABLE MobliFuel ADD EmployeeCode NVARCHAR(20);
    PRINT 'Added EmployeeCode column';
END

-- Update existing records with employee data from EMPLIST table based on tablet number match
-- Create a temporary table to hold employee data from EMPLIST (allow duplicates)
CREATE TABLE #TempEmployeeLookup (
    TabletNO NVARCHAR(20),
    Surname NVARCHAR(50),
    EmployeeCode NVARCHAR(20)
);

-- Insert employee data from EMPLIST (deduplicate by taking the first record for each tablet)
;WITH DeduplicatedEmployees AS (
    SELECT
        [Tablet NO],
        [Surname],
        [Employee Code],
        ROW_NUMBER() OVER (PARTITION BY [Tablet NO] ORDER BY ID) AS RowNum
    FROM EMPLIST.dbo.EMPLIST
    WHERE [Tablet NO] IS NOT NULL AND [Tablet NO] != ''
)
INSERT INTO #TempEmployeeLookup (TabletNO, Surname, EmployeeCode)
SELECT [Tablet NO], [Surname], [Employee Code]
FROM DeduplicatedEmployees
WHERE RowNum = 1;

-- Now update MobliFuel table with employee data
UPDATE mf
SET
    mf.EmployeeSurname = tel.Surname,
    mf.EmployeeCode = tel.EmployeeCode
FROM MobliFuel mf
INNER JOIN #TempEmployeeLookup tel ON mf.CellNo = tel.TabletNO;

-- Drop temporary table
DROP TABLE #TempEmployeeLookup;

PRINT 'Updated existing MobliFuel records with employee surname and code';
GO
