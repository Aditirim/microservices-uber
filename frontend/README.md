# Uber Microservices — AWS Demo Frontend

A React + Vite dashboard demonstrating the four-service Uber microservices backend deployed on Amazon ECS Fargate, Amazon MQ (RabbitMQ), MongoDB Atlas, AWS Cloud Map, and an Application Load Balancer.

## Architecture & Backend Communication

```text
React SPA (Amazon S3 Static Website)
   │  HTTP + Bearer JWT (sessionStorage)
   ▼
Public Application Load Balancer (:80)
   │
   ▼
API Gateway (:3000) — Express Proxy + Explicit CORS
   ├──► User Service (:3001)     ──► MongoDB Atlas (uber_user) & Amazon MQ (ride-accepted consumer)
   ├──► Captain Service (:3002)  ──► MongoDB Atlas (uber_captain) & Amazon MQ (new-ride consumer)
   └──► Ride Service (:3003)     ──► MongoDB Atlas (uber_ride) & Amazon MQ (new-ride / ride-accepted producer)
```

All browser requests go to the public ALB URL (`VITE_API_BASE_URL`). Protected endpoints send `Authorization: Bearer <token>` stored in `sessionStorage` for the current tab session.

## Pages & Features

- **Overview (`/`)**: Displays deployment endpoint, real `GET /health` verification for the ALB/Gateway, honest status for internal services (`Not Directly Queried` until observed via real API calls), active sessions, and the architecture flow.
- **User Dashboard (`/user`)**: User registration, login, profile refresh, ride creation (`POST /ride/create-ride`), and controlled long-polling for `ride-accepted` (`GET /user/accepted-ride`).
- **Captain Dashboard (`/captain`)**: Captain registration, login, profile, availability toggle (`PATCH /captain/toggle-availability`), controlled Start/Stop long-polling for `new-ride` (`GET /captain/new-ride`), and ride acceptance (`PUT /ride/accept-ride?rideId=<ID>`).
- **Live Ride Demo (`/demo`)**: Interactive 7-step timeline visualizing MongoDB persistence and asynchronous RabbitMQ message delivery across User, Captain, and Ride services using live API calls.
- **API Activity Monitor (`/monitor`)**: Records endpoint, HTTP method, status code, duration, outcome, and timestamp for every API request without ever logging tokens, passwords, or secrets.

## Environment Variables

| Variable | Description | Example |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Public URL of the AWS Application Load Balancer / API Gateway | `http://uber-ms-demo-alb-178871332.us-east-1.elb.amazonaws.com` |

Copy `.env.example` to `.env` before running locally (`cp .env.example .env`). Never commit `.env`.

## Local Setup (Windows PowerShell 5.1)

```powershell
cd C:\ese_final_proj_aws\frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`.

## Build & S3 Deployment (Windows PowerShell 5.1)

```powershell
cd C:\ese_final_proj_aws\frontend
npm run build

# Replace <BUCKET_NAME> with Terraform output `frontend_bucket_name`
aws s3 sync dist/ s3://<BUCKET_NAME> --delete
```

## Current Limitations & Security Notes

1. **Public S3 HTTP Website**: Standard S3 static website endpoints use HTTP (not HTTPS). Adding CloudFront + ACM would be required for HTTPS in production.
2. **Logout Cookie Limitation**: The backend `/user/logout` and `/captain/logout` endpoints read `req.cookies.token`. Across separate HTTP origins (`s3-website` -> `elb.amazonaws.com`), browsers may block or omit cross-site cookies; the frontend attempts the logout endpoint with `credentials: "include"` and clears `sessionStorage` locally while honestly reporting whether server-side blacklisting succeeded.
3. **Long-Polling State**: `user` and `captain` backend services keep long-polling listeners in process memory (`desired_count = 1`).
4. **Public Read Bucket Policy**: The S3 bucket grants `s3:GetObject` to `*` for static web assets (`dist/` only). Never upload `.env`, `node_modules`, or Terraform files.
