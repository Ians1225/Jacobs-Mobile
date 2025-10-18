#!/bin/bash
# Mobli App Restore Script
# Generated: 2025-10-15T00:48:40.990Z

echo "🔄 Starting Mobli App Restore..."
echo "Backup Location: backups\backup_2025-10-15T00-48-40"

# Check if web server is running and stop it
echo "🛑 Stopping web server..."
pkill -f "node web_server.js" || echo "No web server running"

# Restore application files
echo "📄 Restoring application files..."
cp -r application/* ../

# Restore data (manual step required)
echo "🗄️ Database data needs to be imported manually:"
echo "  1. Start the web server: node web_server.js"
echo "  2. Go to http://localhost:5889/"
echo "  3. Use the Import Employees feature with: data/emplist_data.csv"
echo "  4. Go to http://localhost:5889/simcards"
echo "  5. Use the Import SIM Cards feature with: data/simcards_data.csv"

echo "✅ Restore preparation complete!"
echo "Please follow the manual steps above to complete the restore."
