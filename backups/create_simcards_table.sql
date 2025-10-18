USE [SQLUSERS];
GO

-- Create SimCards database
IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'SimCards')
CREATE DATABASE [SimCards];
GO

USE [SimCards];
GO

-- Create SimCards table
IF OBJECT_ID('SimCards', 'U') IS NULL
CREATE TABLE [dbo].[SimCards] (
    [ID] INT IDENTITY(1,1) PRIMARY KEY,
    [EmployeeID] INT,
    [EmployeeName] NVARCHAR(255),
    [EmployeeSurname] NVARCHAR(255),
    [EmployeeCode] NVARCHAR(50),
    [SIMCardNumber] NVARCHAR(50) UNIQUE,
    [PhoneNumber] NVARCHAR(20),
    [NetworkProvider] NVARCHAR(100),
    [PlanType] NVARCHAR(100),
    [ActivationDate] DATETIME,
    [ExpiryDate] DATETIME,
    [Status] NVARCHAR(50), -- Active, Suspended, Terminated, etc.
    [IMEI] NVARCHAR(50),
    [DeviceModel] NVARCHAR(100),
    [Department] NVARCHAR(255),
    [CostCenter] NVARCHAR(50),
    [MonthlyCost] DECIMAL(10,2),
    [DataLimit] NVARCHAR(50),
    [Notes] NVARCHAR(MAX),
    [CreatedDate] DATETIME DEFAULT GETDATE(),
    [ModifiedDate] DATETIME DEFAULT GETDATE(),
    [CreatedBy] NVARCHAR(255),
    [ModifiedBy] NVARCHAR(255)
);
GO

-- Create indexes for better performance
CREATE INDEX IX_SimCards_EmployeeID ON [SimCards](EmployeeID);
CREATE INDEX IX_SimCards_SIMCardNumber ON [SimCards](SIMCardNumber);
CREATE INDEX IX_SimCards_PhoneNumber ON [SimCards](PhoneNumber);
CREATE INDEX IX_SimCards_Status ON [SimCards](Status);
GO
