# EMPLIST Database Documentation

## Overview
The EMPLIST database contains comprehensive employee/staff data imported from CSV files. It provides a centralized repository for HR and operational information with proper data formatting and integrity.

## Database Structure

### Database Name
`EMPLIST`

### Table Name
`EMPLIST`

### Primary Key
- `ID` (INT) - Unique identifier for each employee record

### Columns (61 total)

| Column Name | Data Type | Description |
|-------------|-----------|-------------|
| Name | NVARCHAR(255) | Employee's first name |
| Second Name | NVARCHAR(255) | Employee's middle name |
| Preferred Name | NVARCHAR(255) | Employee's preferred name |
| Surname | NVARCHAR(255) | Employee's last name |
| Name Surname | NVARCHAR(255) | Full name combination |
| Employee Code | NVARCHAR(50) | Unique employee identifier |
| Pay Period | NVARCHAR(50) | Payment frequency (Weekly/Monthly) |
| Business Unit | NVARCHAR(255) | Organizational business unit |
| BU code | NVARCHAR(50) | Business unit code |
| Department | NVARCHAR(255) | Department name |
| Job Description | NVARCHAR(255) | Job title/role |
| Start Date | DATETIME | Employment start date |
| End Date | DATETIME | Employment end date (if applicable) |
| Employment status | NVARCHAR(50) | Current status (Employed/Terminated) |
| IDNumber | NVARCHAR(20) | South African ID number |
| Race | NVARCHAR(10) | Racial classification |
| Gender | NVARCHAR(10) | Gender (M/F) |
| Company | NVARCHAR(50) | Company name (ISS/JGMS) |
| Access Control Number | NVARCHAR(50) | Security access number |
| Office Privite Cell No | NVARCHAR(20) | Office phone number (formatted) |
| Cell Phone | NVARCHAR(20) | Mobile phone number (formatted) |
| Tablet NO | NVARCHAR(50) | Tablet device number (formatted) |
| Photo | NVARCHAR(MAX) | Photo attachment path |
| Profile info | NVARCHAR(MAX) | Profile information |
| EPM Info Link | NVARCHAR(MAX) | EPM system link |
| HR Folder link | NVARCHAR(MAX) | HR document folder link |
| ISS Folder Link | NVARCHAR(MAX) | ISS document folder link |
| Controller Text | NVARCHAR(255) | Controller information |
| controller | NVARCHAR(255) | Controller name |
| Manager Profile | NVARCHAR(255) | Manager profile information |
| Manager/Controller | NVARCHAR(255) | Manager or controller name |
| Manager/Controller: Full Names | NVARCHAR(255) | Full name of manager/controller |
| Manager/Controller: Preferred Name | NVARCHAR(255) | Preferred name of manager/controller |
| Tms login profile | NVARCHAR(MAX) | TMS login profile data |
| Attachments | NVARCHAR(MAX) | File attachments |
| TNAStatus | NVARCHAR(50) | TNA status |
| TNA TIme IN | NVARCHAR(50) | TNA time in |
| TNA Time Out | NVARCHAR(50) | TNA time out |
| Time Count | INT | Time count value |
| Compliance Asset Id | NVARCHAR(50) | Compliance asset identifier |
| Department2 | NVARCHAR(255) | Secondary department |
| Fleet Code | NVARCHAR(50) | Fleet code |
| Fleet Code: Registration | NVARCHAR(50) | Vehicle registration |
| Fleet Code: Current Location: Country/Region | NVARCHAR(255) | Fleet location |
| Trailer 1 | NVARCHAR(50) | Trailer 1 information |
| Trailer 1: Registration | NVARCHAR(50) | Trailer 1 registration |
| Trailer 2 | NVARCHAR(50) | Trailer 2 information |
| Trailer 2: Registration | NVARCHAR(50) | Trailer 2 registration |
| Manager/Controller: Job Description | NVARCHAR(255) | Manager's job description |
| Modified | DATETIME | Last modified timestamp |
| Created | DATETIME | Creation timestamp |
| Created By | NVARCHAR(255) | Record creator |
| Modified By | NVARCHAR(255) | Last modifier |
| Item Child Count | INT | Child item count |
| Folder Child Count | INT | Child folder count |
| Label setting | NVARCHAR(255) | Label settings |
| Retention label | NVARCHAR(255) | Retention label |
| Retention label Applied | NVARCHAR(255) | Applied retention label |
| Label applied by | NVARCHAR(255) | Who applied the label |
| Item is a Record | NVARCHAR(10) | Record status |

## Data Import Process

### Source Files
- `Staff.csv` - Sample data (9 records)
- `StaffALL.csv` - Full dataset (561 records)

### Import Features
1. **UPSERT Logic**: Uses SQL MERGE statement to insert new records or update existing ones based on ID
2. **No Duplicates**: Prevents duplicate entries by matching on ID
3. **Data Formatting**:
   - Phone numbers normalized to start with '0' (e.g., 0639132316)
   - Dates parsed from YYYY/MM/DD format to SQL DATETIME
4. **Error Handling**: Skips invalid records and continues processing

### Import Script
`import_csv.js` - Node.js script that:
- Connects to SQL Server
- Creates database and table if needed
- Parses CSV data
- Formats data appropriately
- Executes bulk import with MERGE operations

## How to Use

### Connecting to the Database
```sql
USE EMPLIST;
```

### Basic Queries
```sql
-- Count total employees
SELECT COUNT(*) FROM EMPLIST;

-- Find employees by department
SELECT * FROM EMPLIST WHERE Department = 'Vehicle Operators';

-- Get active employees
SELECT * FROM EMPLIST WHERE [Employment status] = 'Employed';

-- Find employees by ID
SELECT * FROM EMPLIST WHERE ID = 123;
```

### Data Maintenance
- Records are automatically updated on re-import
- No manual duplicate handling required
- All formatting is applied during import

## Technical Details

### Database Server
- SQL Server (JTDEV\DEVSQL)
- Port: 4800
- Authentication: SQL Server (sa)

### Data Integrity
- Primary key constraint on ID
- Proper data types for efficient querying
- Unicode support for international characters

### Performance
- Optimized for read operations
- Indexed primary key
- Efficient UPSERT operations

## File Structure
```
project/
├── config.js          # Database connection settings
├── import_csv.js      # Import script
├── analyze_csv.js     # CSV analysis tool
├── create_table.sql   # Table creation SQL
├── Staff.csv          # Sample data
├── StaffALL.csv       # Full dataset
└── README.md          # This documentation
```

## Dependencies
- Node.js
- mssql (SQL Server driver)
- papaparse (CSV parser)

## Maintenance
- Re-run import script to update data from CSV
- Monitor database size and performance
- Backup regularly
- Update documentation as schema changes
