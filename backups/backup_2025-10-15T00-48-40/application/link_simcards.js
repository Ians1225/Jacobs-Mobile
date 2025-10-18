const sql = require('mssql');
const config = require('./config');

async function linkSimCardsToEmployees() {
  try {
    console.log('🔗 Linking SIM cards to employees based on phone numbers...');

    // Connect to default database
    const pool = await sql.connect(config);

    // Get all employees with tablet numbers
    await pool.request().query('USE EMPLIST');
    const empResult = await pool.request().query(`
      SELECT ID, [Name], [Surname], [Employee Code], [Tablet NO]
      FROM EMPLIST
      WHERE [Tablet NO] IS NOT NULL AND [Tablet NO] != ''
    `);

    console.log(`Found ${empResult.recordset.length} employees with tablet numbers`);

    // Get all SIM cards
    await pool.request().query('USE SimCards');
    const simResult = await pool.request().query('SELECT ID, PhoneNumber FROM SimCards');

    console.log(`Found ${simResult.recordset.length} SIM cards`);

    let linked = 0;
    let notLinked = 0;

    // Create a map of phone numbers to employee data
    const employeeMap = new Map();
    empResult.recordset.forEach(emp => {
      let phone = emp['Tablet NO'].replace(/\D/g, ''); // Clean phone number
      if (phone.startsWith('27')) {
        phone = '0' + phone.substring(2);
      }
      employeeMap.set(phone, {
        id: emp.ID,
        name: emp.Name,
        surname: emp.Surname,
        code: emp['Employee Code']
      });
    });

    console.log(`Created employee map with ${employeeMap.size} entries`);

    // Update SIM cards with employee information
    for (const sim of simResult.recordset) {
      const phone = sim.PhoneNumber ? sim.PhoneNumber.replace(/\D/g, '') : '';
      const employee = employeeMap.get(phone);

      if (employee) {
        // Validate employee data
        const empId = employee.id ? String(employee.id) : null;
        const empName = employee.name ? String(employee.name) : '';
        const empSurname = employee.surname ? String(employee.surname) : '';
        const empCode = employee.code ? String(employee.code) : '';

        console.log(`Updating SIM ${sim.ID} with employee:`, { empId, empName, empSurname, empCode });

        // Update SIM card with employee information
        await pool.request()
          .input('id', sql.Int, sim.ID)
          .input('empId', sql.NVarChar, empId)
          .input('empName', sql.NVarChar, empName)
          .input('empSurname', sql.NVarChar, empSurname)
          .input('empCode', sql.NVarChar, empCode)
          .query(`
            UPDATE SimCards
            SET EmployeeID = @empId,
                EmployeeName = @empName,
                EmployeeSurname = @empSurname,
                EmployeeCode = @empCode,
                ModifiedBy = 'Auto Link',
                ModifiedDate = GETDATE()
            WHERE ID = @id
          `);

        linked++;
        console.log(`✅ Linked SIM ${sim.ID} to ${empName} ${empSurname}`);
      } else {
        notLinked++;
        console.log(`❌ No employee found for SIM ${sim.ID} with phone ${sim.PhoneNumber}`);
      }
    }

    await pool.close();

    console.log('\n📊 Linking Results:');
    console.log(`✅ Linked: ${linked}`);
    console.log(`❌ Not linked: ${notLinked}`);
    console.log(`📈 Success rate: ${((linked / simResult.recordset.length) * 100).toFixed(1)}%`);

  } catch (err) {
    console.error('❌ Linking failed:', err);
  }
}

linkSimCardsToEmployees();
