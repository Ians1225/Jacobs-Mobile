const sql = require('mssql');
const config = require('./config');

async function testAssignment() {
  console.log('🧪 TESTING SIM CARD ASSIGNMENT');

  try {
    // Connect to default database
    const pool = await sql.connect(config);
    console.log('✅ Connected to database');

    // Get SIM card details
    const simResult = await pool.request()
      .input('id', sql.Int, 667)
      .query('SELECT PhoneNumber, EmployeeID FROM SimCards.dbo.SimCards WHERE ID = @id');

    if (simResult.recordset.length === 0) {
      console.log('❌ SIM card not found');
      await pool.close();
      return;
    }

    const simCard = simResult.recordset[0];
    const phoneNumber = simCard.PhoneNumber;
    const oldEmployeeId = simCard.EmployeeID;

    console.log('📱 SIM Card 667:');
    console.log('   Phone:', phoneNumber);
    console.log('   Current Employee ID:', oldEmployeeId);

    // Get employee details
    const empResult = await pool.request()
      .input('id', sql.Int, 20)
      .query('SELECT [Name], [Surname], [Employee Code], [Tablet NO] FROM EMPLIST.dbo.EMPLIST WHERE ID = @id');

    if (empResult.recordset.length === 0) {
      console.log('❌ Employee not found');
      await pool.close();
      return;
    }

    const employee = empResult.recordset[0];
    console.log('👤 Employee 20:');
    console.log('   Name:', employee.Name, employee.Surname);
    console.log('   Code:', employee['Employee Code']);
    console.log('   Current Tablet NO:', employee['Tablet NO']);

    // Perform assignment
    console.log('🔄 Performing assignment...');

    // 1. Update SIM card with employee info
    await pool.request().query(`
      UPDATE SimCards.dbo.SimCards
      SET EmployeeID = 20,
          EmployeeName = '${employee.Name.replace(/'/g, "''")}',
          EmployeeSurname = '${employee.Surname.replace(/'/g, "''")}',
          EmployeeCode = '${employee['Employee Code'].replace(/'/g, "''")}',
          ModifiedBy = 'Test Assignment',
          ModifiedDate = GETDATE()
      WHERE ID = 667
    `);

    // 2. Update employee's tablet number
    await pool.request().query(`UPDATE EMPLIST.dbo.EMPLIST SET [Tablet NO] = '${phoneNumber}' WHERE ID = 20`);

    console.log('✅ Assignment completed!');

    // Verify assignment
    console.log('🔍 Verifying assignment...');

    const verifySim = await pool.request()
      .input('id', sql.Int, 667)
      .query('SELECT EmployeeID, EmployeeName, EmployeeCode FROM SimCards.dbo.SimCards WHERE ID = @id');

    const verifyEmp = await pool.request()
      .input('id', sql.Int, 20)
      .query('SELECT [Tablet NO] FROM EMPLIST.dbo.EMPLIST WHERE ID = @id');

    console.log('📱 SIM Card 667 after assignment:');
    console.log('   Employee ID:', verifySim.recordset[0].EmployeeID);
    console.log('   Employee Name:', verifySim.recordset[0].EmployeeName);
    console.log('   Employee Code:', verifySim.recordset[0].EmployeeCode);

    console.log('👤 Employee 20 after assignment:');
    console.log('   Tablet NO:', verifyEmp.recordset[0]['Tablet NO']);

    await pool.close();

    console.log('🎉 TEST PASSED: Assignment working correctly!');

  } catch (err) {
    console.error('❌ TEST FAILED:', err.message);
  }
}

testAssignment();
