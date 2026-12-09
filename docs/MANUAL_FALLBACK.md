# Manual / Offline Fallback Standard Operating Procedure (SOP)

This document satisfies the **Inclusive Access & Manual Fallback** requirement (CTU Integrated Final Project Section 5.1 #7).

## 1. When to Activate Manual Fallback
Activate this procedure if:
- The web application or API server (`/health`) is unreachable for more than 10 minutes.
- Internet connectivity at the rental counter/kiosk is down.

## 2. Offline Walk-In Rental Process
1. **Verify Identity & Item**: Staff inspects the renter's valid ID and confirms physical item availability on the shelf.
2. **Paper Rental Slip**: Record the following on the pre-printed Rentify Offline Slip:
   - Temporary Reference ID (`OFFLINE-YYYYMMDD-###`)
   - Customer Full Name, Contact Number, and Email
   - Item Name / Listing ID, Start Date, Expected Return Date
   - Daily Rate, Total Amount Due, and Payment Method (`Cash`)
   - Customer Signature & Staff Initials
3. **Issue Receipt**: Give the carbon-copy slip to the customer and retain the original in the counter binder.

## 3. Reconciliation Upon System Recovery
1. Open the Staff Workspace → **Kiosk Booking** (`/staff/assisted-booking`).
2. Enter each offline slip into the **Staff-Assisted Booking** form (`POST /api/staff/assisted-booking`), which records `Channel = "kiosk"` and generates the official `RT-yyyyMMdd-XXXXXXXX` tracking number.
3. Update the rental status to `active` (if picked up) or `completed` (if already returned) so `RentalStatusHistory` and `ActivityLogs` remain complete.
4. Staple the official tracking reference onto the paper slip and file it for audit.
