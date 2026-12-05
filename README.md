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

## What it does

- Search and browse club resources.
- Manage club resources and events.
- Submit, review, and track borrowing requests.
- Approve, reject, cancel, and complete returns for requests.
- Track resource availability and sustainability estimates.
- Switch explicitly between **Live** data and browser-local **Demo** data. Demo changes are stored in that browser and do not update Firestore.

## Technology

- **Frontend:** React 19, TypeScript, Vite
- **API:** Node.js and Express
- **Identity:** Firebase Authentication
- **Application data:** Cloud Firestore, accessed by the API using the Firebase Admin SDK
- **Images:** Firebase Storage when configured; local uploads are available for development

The browser uses the Express API for application records. Keep Firebase Admin credentials on the backend; never put them in frontend environment variables or commit them to the repository.
## Run locally

Requirements: Node.js and npm.

Install dependencies from the repository root:

```bash
npm install --legacy-peer-deps
npm install --prefix backend
```

Configure local environment files:

1. Copy `.env.example` to `.env`. Set `VITE_FIREBASE_WEB_API_KEY`; leave `VITE_API_BASE_URL` empty for the local Vite proxy.
2. Copy `backend/.env.example` to `backend/.env`. Configure `FIREBASE_WEB_API_KEY` and Firebase Admin credentials using `FIREBASE_SERVICE_ACCOUNT_PATH` or `FIREBASE_SERVICE_ACCOUNT_JSON`. Set `CORS_ORIGIN` for the frontend origin. `FIREBASE_STORAGE_BUCKET` is optional.
3. Use a development or test Firebase project. Do not use production credentials for local tests.

Start the API and frontend in separate terminals:

```bash
npm run dev:backend
```

```bash
npm run dev
```

The API listens at `http://localhost:5000`; the frontend listens at `http://localhost:3000` and proxies `/api` requests to the API. The frontend can also be explored in Demo mode without making changes to Live data.

## Verification commands

Run from the repository root:

```bash
npm run lint
npm run test:frontend
npm run build
```

Backend integration tests require Firebase credentials and write temporary test data. Run them only against a disposable test Firebase project:

```bash
npm run test:backend
npm run test:borrowing --prefix backend
```

### Controlled UAT / QA Login Accounts

| Role | Email | Password | Purpose |
| :--- | :--- | :--- | :--- |
| **System Admin** | `admin@admin.com` | `Admin123!` | Platform admin, club creation, dashboard metrics |
| **Club 1 (Owner)** | `pekom.club@um.edu.my` | `Pekom123!` | Persatuan Komputer UM — owns projectors, speakers, easels |
| **Club 2 (Borrower)** | `hafiz@um.edu.my` | `Robo123!` | Robotics Engineering Community — borrower & soldering kit owner |
| **Club 3 (Inactive)** | `inactive.club@um.edu.my` | `Inactive123!` | Deactivated account verification (`403 ACCOUNT_DISABLED`) |

## Deployment

The project contains [`render.yaml`](render.yaml) for the Express API and [`vercel.json`](vercel.json) for the frontend.

1. Configure Firebase Authentication and Cloud Firestore in the target project. From the repository root, deploy the [Firestore indexes](firestore.indexes.json) using `firebase deploy --only firestore:indexes --project <project-id>`.
2. Deploy `backend/` to Render. Set `FIREBASE_SERVICE_ACCOUNT_JSON` and `FIREBASE_WEB_API_KEY` in the service environment, and set `CORS_ORIGIN` to the Vercel frontend origin. Set `FIREBASE_STORAGE_BUCKET` for persistent image uploads. Render uses `/api/health` for service checks.
3. Deploy the repository root to Vercel. Set `VITE_API_BASE_URL` to the deployed API origin without a trailing `/api` and `VITE_FIREBASE_WEB_API_KEY` to the matching Firebase Web API key.
4. Before using a Live dataset, restrict development-only routes, review existing borrowing records for the current `requesterClubId` field, and complete hosted acceptance in a staging environment.

## Project structure

| Path | Purpose |
| --- | --- |
| `src/` | React frontend application |
| `src/components/` | Shared UI components |
| `src/pages/` | Marketplace, club, request, and dashboard pages |
| `src/context/` | Shared app state and Live/Demo mode |
| `src/services/` | API and authentication clients |
| `src/data/seedData.ts` | Browser-local Demo fixtures |
| `backend/` | Express API, Firebase Admin integration, scripts, and backend tests |
| `docs/` | Requirements, API contracts, test strategy, and project notes |
| `evidence/` | Project and verification evidence |
| `firestore.indexes.json` | Firestore composite index definitions |
| `render.yaml`, `vercel.json` | Backend and frontend deployment configuration |

## Project documentation

- [Software requirements](docs/Requirements.md)
- [API contracts](docs/api-contracts.md)
- [Test strategy](docs/test-strategy.md)
- [Sprint acceptance checklist](docs/sprint-acceptance-checklist.md)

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
