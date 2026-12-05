# EventPool

EventPool is a web application for University of Malaya student clubs to share reusable event equipment. Clubs can publish what they have, request items from other clubs, and track each loan from pickup to verified return. The project supports SDG 12 (Responsible Consumption and Production) and SDG 13 (Climate Action) by encouraging reuse.

**WIX2002 — Project Management**  
[Open the hosted frontend on Vercel](https://event-pool.vercel.app/)

## Use EventPool

| Role | What you can do |
| --- | --- |
| Visitor | Browse and search the marketplace, view resource details and the club directory, see sustainability estimates, and submit a club access request. |
| Club representative | Manage your club profile, events and listings. Request equipment from another club, track sent and received requests, approve or reject requests for your inventory, and verify returns. |
| Platform administrator | Review club access requests, manage club accounts and view platform activity. |

**Live mode** uses the Express API and Firebase. Borrowing and club management require a signed-in club account. **Demo mode** uses browser-local sample data and saves changes in that browser. Use Demo for a walkthrough without a Firebase account or Live data changes.

### Borrowing and returns

`Pending → Approved → Borrowed → Return Pending → Completed`

1. The borrower selects a resource, quantity, event, and pickup and return dates, then submits a request.
2. The owner can approve the request and reserve the quantity, or reject it. The borrower may cancel a pending or approved request before collection. The owner may also cancel an approved request after its pickup date has passed. Cancelling an approved request releases its reservation.
3. The owner marks the request as borrowed at pickup. An approved request past pickup displays **Pickup Overdue**. A borrowed request past its expected return date displays an overdue return. These indicators leave the underlying request status intact.
4. The borrower reports the return. The owner confirms the condition and reusable, damaged, and missing counts. Completion restores only the verified reusable quantity to available stock.

The sustainability dashboard reports completed sharing cycles and verified reusable units, with estimated avoided expenditure and waste based on recorded purchase intent, unit cost, and unit weight where applicable.

## Run locally

Use Node.js 22.12+ (an LTS release is recommended), npm, and Git.

```bash
git clone https://github.com/NgYueQhi-2025/EventPool.git
cd EventPool
npm install --legacy-peer-deps
npm install --prefix backend
```

For a **Demo** walkthrough, start the frontend with `npm run dev`, open [http://localhost:3000](http://localhost:3000), and select **Try Demo** in the navigation bar.

Follow these steps for **Live** development.

1. Set up a dedicated Firebase development project with Cloud Firestore and Email/Password sign-in. Use a provisioned EventPool admin or club account.
2. Copy [`.env.example`](.env.example) to `.env` in the repository root. Set `VITE_FIREBASE_WEB_API_KEY` and leave `VITE_API_BASE_URL` empty so Vite can proxy requests locally.
3. Copy [`backend/.env.example`](backend/.env.example) to `backend/.env` and set the backend values below. Use credentials from the same Firebase project as the frontend key.

| Backend variable | Local value or purpose |
| --- | --- |
| `PORT` | `5000` by default. |
| `CORS_ORIGIN` | `http://localhost:3000` for the default frontend origin. |
| `FIREBASE_WEB_API_KEY` | Web API key for the development Firebase project. |
| `FIREBASE_SERVICE_ACCOUNT_PATH` or `FIREBASE_SERVICE_ACCOUNT_JSON` | Absolute path to the development service-account file, or its JSON contents. Keep both out of Git and the frontend. |
| `FIREBASE_STORAGE_BUCKET` | Optional Firebase Storage bucket name. When omitted, local development uploads use the backend upload directory. |

Run the API and frontend in separate terminals from the repository root.

```bash
npm run dev:backend
```

```bash
npm run dev
```

The frontend is at [http://localhost:3000](http://localhost:3000). Vite proxies `/api` and `/uploads` to port 5000. Check the API with [http://localhost:5000/api/health](http://localhost:5000/api/health).

## Verification and UAT

Run the type check, production build, frontend tests, and credential-free backend unit suites from the repository root.

```bash
npm run lint
npm run build
npm run test:frontend
npm run test:overdue --prefix backend
npm run test:sustainability --prefix backend
npm run test:access-requests --prefix backend
```

Run the integration suites only against a disposable Firebase test project. They create or change accounts and application records.

```bash
npm run test:backend
npm run test:borrowing --prefix backend
```

For manual UAT, have QA provision an administrator, two active clubs that can act as borrower and owner, and one disabled club account. Obtain sign-in details privately. Check fresh sign-in and role access, browse and filter listings, and complete a loan from request to verified return. Confirm that approval reserves stock, cancellation releases it, and damaged or missing units stay out of available stock. Check the workflow on desktop and mobile.

### Recorded results

| Evidence | Result |
| --- | --- |
| 5 December 2026 source review at [`ee445ee`](https://github.com/NgYueQhi-2025/EventPool/commit/ee445eecb2d689fcf27a8e45bd5482055e7291d7) | Nine backend unit tests passed for overdue rules, access-request validation, and sustainability metrics. Four frontend tests passed for Live data state and overdue rules using Node's test runner on the fetched source. |
| 2 December 2026 workspace retest | Type check, production build, public catalogue, Demo/Live separation, and sustainability figures passed in that workspace. See the [acceptance checklist](docs/sprint-acceptance-checklist.md) for individual results. |
| Remaining acceptance | The latest full frontend build and test script, fresh sign-in and role checks, mobile layout, and hosted end-to-end operation still require verification. Authenticated borrowing, inventory persistence, rollback, and concurrent approvals require isolated Firebase data. Recheck incoming requester names on stored records and the borrow-form validation alert in the browser. |

See the [defect log](docs/BUGS.md) for tracked issues. The hosted frontend link is provided for walkthroughs. Full hosted UAT sign-off is pending.

## Deployment

The project contains [`render.yaml`](render.yaml) for the Express API and [`vercel.json`](vercel.json) for the frontend.

1. Configure Firebase Authentication and Cloud Firestore in the target project. From the repository root, deploy the [Firestore indexes](firestore.indexes.json) using `firebase deploy --only firestore:indexes --project <project-id>`.
2. Deploy `backend/` to Render. Set `FIREBASE_SERVICE_ACCOUNT_JSON` and `FIREBASE_WEB_API_KEY` in the service environment, and set `CORS_ORIGIN` to the Vercel frontend origin. Set `FIREBASE_STORAGE_BUCKET` for persistent image uploads. Render uses `/api/health` for service checks.
3. Deploy the repository root to Vercel. Set `VITE_API_BASE_URL` to the deployed API origin without a trailing `/api` and `VITE_FIREBASE_WEB_API_KEY` to the matching Firebase Web API key.
4. Before using a Live dataset, restrict development-only routes, review existing borrowing records for the current `requesterClubId` field, and complete hosted acceptance in a staging environment.

## Technology and project structure

The React 19 and TypeScript frontend is built with Vite. It calls a Node.js and Express API, which uses the Firebase Admin SDK to access Cloud Firestore and Firebase Storage. Sign-in uses Firebase Authentication.

| Path | Purpose |
| --- | --- |
| `src/components/`, `src/pages/` | Reusable UI and application views |
| `src/context/`, `src/services/` | Shared state, Live/Demo mode, API and authentication clients |
| `src/data/seedData.ts` | Demo fixtures |
| `backend/src/`, `backend/tests/` | Express routes, Firebase integration, and backend tests |
| `docs/`, `evidence/` | Project documentation, test records, and supporting evidence |

## Project documentation

- [Software requirements](docs/Requirements.md)
- [API contracts](docs/api-contracts.md)
- [Test strategy](docs/test-strategy.md)
- [Sprint acceptance checklist](docs/sprint-acceptance-checklist.md)
- [Defect log](docs/BUGS.md)

## Team

| Member | Role | Responsibilities |
|------|------|------------------|
| Ng Yue Qhi | Project Manager | • Own project coordination, the task board, risk register, weekly meeting minutes, and milestone reviews<br>• Check weekly whether work is completed, delayed, or blocked<br>• Resolve cross-team dependencies<br>• Ensure every decision is documented |
| Ng Geok Liu | Requirements & Research Analyst | • Identify the needs of UM student clubs<br>• Interview UM club representatives and validate scope<br>• Write student-owned user stories and define acceptance criteria<br>• Work with QA to confirm each requirement is testable<br>• Organize feedback sessions in Weeks 8–11 |
| Jasmine Chin Ying Hui | UI/UX Designer (Lead) | • Design the landing/login screen, resource marketplace, and resource details<br>• Define search/filter interactions, form validation feedback, and mobile responsiveness |
| Yew Lienn | UI/UX Designer | • Design the borrow request form, club management, and sustainability dashboard screens (resource creation, request approval, return confirmation, impact charts)<br>• Coordinate the shared design system with M3 |
| Josephine Ding Jie Yu | Frontend Developer (Lead) | • Implement borrower-facing pages: resource search, filtering, item details, borrowing forms, request status, and error handling |
| Ng Shao Ern | Frontend Developer | • Implement club profiles, resource listing management, owner approvals, and return verification<br>• Build sustainability dashboard visualizations |
| Jasmine Chin Jia Yee | Backend/Database Developer (Lead) | • Own database architecture, authentication, club permissions, resource CRUD operations, image storage, and API contracts<br>• Coordinate database integration with M8 |
| Tee Wen Yun | Backend/Database Developer | • Own borrowing requests, approval/rejection, inventory reservations, cancellation, return verification, and overdue indicators<br>• Calculate sustainability metrics |
| Wei Xin | QA Engineer | • Prepare test cases from acceptance criteria and track defects<br>• Verify full borrowing workflows<br>• Coordinate user acceptance testing<br>• Manage prototype deployment |
| Goh Zhi Xuan | Financial & Documentation Manager | • Maintain the budget baseline and actual expense records<br>• Organize weekly authentic footage and manage subtitles<br>• Organize the velocity chart |
