# Database Backup & Recovery Procedure

This document satisfies the **DBMS Backup and Recovery** requirement (CTU Integrated Final Project Section 6.1).

## 1. Backup Procedure (SQL Server)

Run a full database backup before deployments, schema migrations, or weekly checkpoints:

```sql
BACKUP DATABASE [Rentify_DB]
TO DISK = N'C:\Backups\Rentify_DB_Full.bak'
WITH FORMAT, MEDIANAME = 'RentifyBackup', NAME = 'Full Backup of Rentify_DB', COMPRESSION;
GO
```

Verify backup integrity without restoring:

```sql
RESTORE VERIFYONLY FROM DISK = N'C:\Backups\Rentify_DB_Full.bak';
GO
```

## 2. Tested Restore Procedure

To restore `Rentify_DB` from a verified `.bak` file (tested against local SQL Server):

```sql
USE master;
GO
ALTER DATABASE [Rentify_DB] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
GO
RESTORE DATABASE [Rentify_DB]
FROM DISK = N'C:\Backups\Rentify_DB_Full.bak'
WITH REPLACE, RECOVERY;
GO
ALTER DATABASE [Rentify_DB] SET MULTI_USER;
GO
```

## 3. Post-Restore Verification Checklist

1. Confirm row counts across core tables (`Users`, `Listings`, `Rentals`, `Payments`, `ActivityLogs`).
2. Start `BackendApi` and verify `GET /health` returns `200 Healthy`.
3. Log in with a test account and verify `GET /api/rentals/my` and `GET /api/Admin/audit-logs` return expected records.
