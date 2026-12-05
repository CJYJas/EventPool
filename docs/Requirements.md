# EventPool — Software Requirements Specification

**Project:** EventPool (Circular Resource-Sharing Platform for UM Student Clubs)  
**SDG Alignment:** SDG 12 (Responsible Consumption & Production), SDG 13 (Climate Action)

---

## 1. Overview

EventPool is a centralised web application enabling University of Malaya (UM) student clubs to list, discover, borrow, and return reusable event equipment. It replaces informal WhatsApp/personal-contact coordination with structured inventory management, accountability, and reuse tracking.

### User Roles

- **Club Representative:** Manages their club's profile, inventory, and transactions (can act as both borrower and owner).
- **Borrower:** Searches listings, submits requests, tracks status, and reports returns.
- **Resource Owner:** Manages listings, approves/rejects requests, and verifies returns.

### Scope

- **In Scope:** Resource marketplace & search, inventory management, borrowing workflow (request/approve/reject/cancel), conflict & overdue detection, return verification & condition tracking, club profiles, in-app status notifications, privacy controls, and a sustainability dashboard. Firebase Cloud Messaging (FCM) push notifications remain a planned enhancement.
- **Out of Scope:** Online payments/deposits, delivery/logistics, external UM system integrations, automated penalty collection, and native mobile apps.

---

## 2. Functional Requirements

> **Priority:** `Must` = Core MVP | `Should` = Secondary / Priority-dependent

| ID | Module | Requirement | Priority |
| :--- | :--- | :--- | :--- |
| **FR1.1** | Marketplace | Search and filter resources by name, category, availability, and location. | Must |
| **FR1.2** | Marketplace | Display resource details, owner club, available quantity, condition, and status. | Must |
| **FR1.3** | Marketplace | Display borrowing schedules based on the owner's privacy settings. | Should |
| **FR2.1** | Inventory | Authorised reps can add, edit, archive, and upload images for listings. | Must |
| **FR2.2** | Inventory | Resource owners can mark items as unavailable. | Must |
| **FR2.3** | Inventory | Automatically update inventory upon approvals, cancellations, and verified returns. | Must |
| **FR2.4** | Inventory | Clubs can configure visibility for contact details and borrowing schedules. | Should |
| **FR3.1** | Borrowing | Borrowers submit requests with resource, quantity, event, purpose, and pickup/return dates. | Must |
| **FR3.2** | Borrowing | Validate requested quantities, availability, and date ranges upon submission. | Must |
| **FR3.3** | Borrowing | Owners can approve (reserving quantity) or reject requests. | Must |
| **FR3.4** | Borrowing | Borrowers can view request history/status and cancel requests where permitted. | Must |
| **FR3.5** | Borrowing | Dynamically flag return overdue only when `currentDate > expectedReturnDate` and status is `Borrowed`; dynamically flag pickup overdue only when `currentDate > pickupDate` and status is `Approved`. Overdue flags do not change request status. | Must |
| **FR3.6** | Borrowing | Send borrowing-status notifications via Firebase. Overdue flags do not trigger automatic reminders or penalties. | Should |
| **FR4.1** | Club Profiles | Display club info, listed resources, and borrowing/lending history. | Must |
| **FR4.2** | Club Profiles | Authorised reps can manage their club's active transactions. | Must |
| **FR5.1** | Returns | Borrowers report returns; owners verify them and record item condition. | Must |
| **FR5.2** | Returns | Owners can log damaged or missing items upon return. | Must |
| **FR5.3** | Returns | Restore **only** verified reusable quantities to inventory and retain return records. | Must |
| **FR6.1** | Sustainability | Display completed sharing transactions and total quantity of reused resources. | Must |
| **FR6.2** | Sustainability | Estimate avoided expenditure and waste when reliable item data is available. | Should |
| **FR6.3** | Sustainability | Clearly label all sustainability metrics as estimates and state underlying assumptions. | Must |

### Borrowing Lifecycle & Statuses

1. **Pending:** Awaiting owner decision.
2. **Approved:** Accepted; requested quantity is reserved.
3. **Rejected:** Declined; no quantity reserved.
4. **Borrowed:** Item collected by borrower.
5. **Return Pending:** Borrower reported return; awaiting owner verification.
6. **Completed:** Owner verified return; reusable quantities restored.
7. **Cancelled:** Request withdrawn; any reserved quantities released.
8. **Overdue (Flag):** Indicator applied to active borrowings past their expected return date (does not overwrite base status).

---

## 3. Non-Functional Requirements

| ID | Category | Requirement |
| :--- | :--- | :--- |
| **NFR1** | Performance | Search results must render within 3 seconds under normal load. |
| **NFR2** | Usability | Clear labels and consistent workflows requiring minimal user training. |
| **NFR3** | Compatibility | Support modern desktop/mobile web browsers and responsive screen sizes. |
| **NFR4** | Access Control | Only authorised club representatives can manage their club's resources and transactions. |
| **NFR5** | Data Integrity | Available resource quantities must never drop below zero. |
| **NFR6** | Concurrency | Simultaneous approvals and other inventory transitions must use atomic Firestore transactions to prevent overbooking. |
| **NFR7** | Privacy | Restricted schedules and contact info must only be exposed to permitted users. |
| **NFR8** | Reliability | Failed Firestore transactions must leave inventory and request state unchanged rather than partially updated. |
| **NFR9** | Auditability | Retain all completed borrowing and return records for reporting and accountability. |
| **NFR10** | Transparency | Sustainability calculations must explicitly document their assumptions and limitations. |

---

## 4. Business Rules & Inventory Logic

- **Authorization:** Only verified club reps can mutate their club's listings or approve/verify transactions.
- **Reservation & Stock:**
  - Approval reserves stock; rejection or cancellation releases it.
  - Borrower return reports do **not** restore stock; only owner verification restores reusable units.
  - Damaged or missing units are permanently deducted from available inventory.
  - Archiving a listing hides it from new requests without deleting historical records.
- **Data Separation:** Resource availability and request statuses are tracked independently.

### Inventory State Example

| Action | Available Stock |
| :--- | :---: |
| Initial listing created | `2` |
| Request for 1 unit approved (Reserved) | `1` |
| Borrower collects item (`Borrowed`) | `1` |
| Owner verifies return as reusable (`Completed`) | `2` |

---

## 5. System Architecture & Data Model

### Logical Architecture

```text
       [Club Representatives / Admins]
                      |
                      v
          [React Web Application]
             |             |
             | sign-in     | REST API + Firebase ID token
             v             v
       [Firebase Auth]  [Express API]
                            |
                     [Firebase Admin SDK]
                       /       |       \
                      v        v        v
                [Firestore] [Firebase  [Local uploads
                             Storage*]  fallback*]

       [Firebase Cloud Messaging (FCM)]
             Planned push-notification enhancement
```

- **Primary backend:** The React application calls the Express REST API. Firebase Authentication provides sign-in; the API verifies Firebase ID tokens and uses the Firebase Admin SDK to authorize requests and access Cloud Firestore. Application data is not stored in Supabase or PostgreSQL.
- **Persistence:** Cloud Firestore is the source of truth for clubs, resources, events, and borrowing requests. Inventory-changing actions use Firestore transactions. The API, rather than the browser, performs application-data reads and writes.
- **Images:** Resource images use Firebase Storage when configured; the backend also supports a local uploads fallback for development.
- **Notifications:** In-app status indicators are present. FCM push notifications and automated reminders are not part of the current implementation and remain a planned enhancement.

### Core Firestore Collections

- **`Admins`:** Admin profiles associated with Firebase Authentication accounts.
- **`Clubs`:** Club profile and authorization fields, including `clubId`, `clubName`, `authUid`, and `isActive`.
- **`Resources`:** Inventory documents, including `resourceId`, `clubId`, quantity fields, condition, availability, and image URL.
- **`Events`:** Club-owned events, including `eventId`, `clubId`, `eventName`, and `eventDate`.
- **`BorrowingRequests`:** Request and return-lifecycle data, including `requestId`, `resourceId`, `requesterClubId`, `ownerClubId`, `eventId`, `quantity`, dates, and `status`. Return verification fields are stored with the request; there is no separate `ReturnRecords` collection in the current implementation.
- Firebase Authentication stores user identities. A separate application `Users` or `Notifications` collection is not currently used.

---

## 6. Definition of Done (Demo Readiness)

The MVP is complete when end-to-end testing verifies:

- [ ] Users can search, filter, and view resources respecting club privacy settings.
- [ ] Authorised reps can create, edit, and archive resource listings (including image uploads).
- [ ] Borrowers can submit valid requests, view status, and report returns.
- [ ] Owners can approve/reject requests, see return/pickup overdue indicators, cancel approved pickup-overdue requests with a recorded reason, and verify return conditions.
- [ ] Inventory updates atomically via Firestore transactions (reserving on approval, excluding damaged/missing units on return).
- [ ] If FCM push notifications are implemented, verify status notifications and reminders end to end.
- [ ] Sustainability dashboard displays completed transactions, reused counts, and clearly labelled estimates.

---

## 7. Open Decisions

- **Notifications:** Decide whether to implement FCM push notifications and, if so, how the Express backend or a scheduled job will trigger status updates and overdue reminders.
- **Policies:** Confirm supported browser matrix, default privacy tiers, late-return penalty rules, and sustainability estimation formulas.
