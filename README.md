# 🚗 Uber Microservices on AWS

A containerized, event-driven ride-booking application built using **Node.js, Express, React, Docker, RabbitMQ, MongoDB Atlas, and AWS ECS Fargate**. The project demonstrates a production-oriented microservices architecture with asynchronous communication, service discovery, infrastructure automation, and centralized monitoring.

The application is deployed on AWS using Terraform (Infrastructure as Code), with Amazon ECS Fargate managing containerized services and Amazon MQ (RabbitMQ) handling asynchronous ride events.

---

## 📌 Table of Contents

- [Project Overview](#-project-overview)
- [Architecture](#-system-architecture)
- [Technology Stack](#-technology-stack)
- [Microservices](#-microservices)
- [Ride Booking Workflow](#-ride-booking-workflow)
- [AWS Infrastructure](#-aws-infrastructure)
- [Repository Structure](#-repository-structure)
- [Local Setup](#-local-setup)
- [Environment Variables](#-environment-variables)
- [Terraform Deployment](#-terraform-deployment)
- [Testing](#-testing)
- [Security](#-security-considerations)
- [Engineering Decisions](#-key-engineering-decisions)
- [Known Limitations](#-known-limitations)
- [Future Improvements](#-future-improvements)

---

## 🚀 Project Overview

This project simulates a simplified Uber-like ride-booking platform using four independently deployable microservices.

Instead of building a monolithic backend, the application separates responsibilities into independent services that communicate through HTTP APIs and asynchronous RabbitMQ messaging.

### Key Highlights

| Component | Implementation |
|---|---|
| Backend | 4 independent Node.js microservices |
| Frontend | React 18 + Vite 6 |
| API Gateway | Express.js + HTTP Proxy |
| Containerization | Docker |
| Container Orchestration | AWS ECS Fargate |
| Message Broker | Amazon MQ (RabbitMQ) |
| Service Discovery | AWS Cloud Map |
| Database | MongoDB Atlas |
| Container Registry | Amazon ECR |
| Infrastructure as Code | Terraform |
| Monitoring | Amazon CloudWatch |
| Secrets Management | AWS Secrets Manager |
| Frontend Hosting | Amazon S3 |

### Core Features

- Separate passenger and captain authentication.
- Passenger registration and login.
- Captain registration and login.
- Captain availability management.
- Ride creation and acceptance.
- Asynchronous ride notifications using RabbitMQ.
- HTTP long-polling for near-real-time ride updates.
- Independent databases for each microservice.
- Automatic service discovery using AWS Cloud Map.
- Containerized deployment using ECS Fargate.
- Infrastructure provisioning using Terraform.

---

## 🏗️ System Architecture

The application follows a microservices architecture deployed inside an AWS VPC.

The frontend is hosted on Amazon S3 and communicates with the backend through an Application Load Balancer (ALB).

The ALB forwards requests to the API Gateway, which routes them to the appropriate microservice using AWS Cloud Map.

RabbitMQ handles asynchronous communication between services, while MongoDB Atlas provides persistent storage.

### Architecture Components

1. **Frontend:** React SPA hosted on Amazon S3.
2. **Application Load Balancer:** Provides the public entry point for backend API requests.
3. **API Gateway:** Routes incoming requests to the appropriate microservice.
4. **ECS Fargate:** Runs the four backend services as independent containers.
5. **AWS Cloud Map:** Provides private DNS-based service discovery.
6. **Amazon MQ:** Hosts RabbitMQ inside private subnets.
7. **MongoDB Atlas:** Stores user, captain, and ride information.
8. **AWS Secrets Manager:** Securely stores application credentials.
9. **Amazon ECR:** Stores Docker container images.
10. **Amazon CloudWatch:** Collects application logs.

### AWS Network Design

- VPC CIDR: `10.0.0.0/16`
- Availability Zones: 2
- Public Subnets: 2
- Private Subnets: 2
- Internet Gateway: Provides internet connectivity to public subnets.
- ECS Tasks: Deployed in public subnets with public IP assignment for outbound connectivity.
- Amazon MQ: Deployed in private subnets.
- Security Groups: Restrict service-to-service communication.

**Important:** Although ECS tasks receive public IP addresses, their security groups do not allow unrestricted public inbound access. Backend access is restricted to the appropriate upstream security groups.

---

## 🧰 Technology Stack

### Backend
- Node.js 22
- Express.js
- JavaScript
- JSON Web Tokens (JWT)
- bcrypt
- amqplib
- express-http-proxy

### Frontend
- React 18
- Vite 6
- JavaScript
- React Router
- Fetch API
- Session Storage

### Cloud & DevOps
- Amazon Web Services (AWS)
- Docker
- Docker Compose
- Terraform
- AWS ECS Fargate
- Amazon ECR
- Application Load Balancer
- AWS Cloud Map
- Amazon MQ
- Amazon S3
- AWS Secrets Manager
- AWS IAM
- Amazon CloudWatch
- MongoDB Atlas

---

## ⚙️ Microservices

The backend consists of four independently deployable services.

### 1. API Gateway

**Port:** `3000`

The API Gateway acts as the single entry point for all frontend backend requests.

Responsibilities:
- Routes requests to User, Captain, and Ride services.
- Uses Express HTTP Proxy for request forwarding.
- Resolves backend services through Cloud Map DNS.
- Handles CORS configuration.
- Exposes a health-check endpoint.

Example service routing:

| Request Prefix | Destination |
|---|---|
| `/user/*` | User Service |
| `/captain/*` | Captain Service |
| `/ride/*` | Ride Service |

### 2. User Service

**Port:** `3001`

Handles passenger-related operations.

Responsibilities:
- User registration and authentication.
- Password hashing using bcrypt.
- JWT generation and validation.
- User profile management.
- Logout and token blacklisting.
- Receiving accepted ride notifications.

Database: `uber_user`

Main endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/user/register` | Register passenger |
| POST | `/user/login` | Passenger login |
| GET | `/user/profile` | Get passenger profile |
| GET | `/user/logout` | Logout |
| GET | `/user/accepted-ride` | Wait for accepted ride |

The accepted-ride endpoint uses HTTP long-polling to deliver ride acceptance events.

### 3. Captain Service

**Port:** `3002`

Handles driver-related operations.

Responsibilities:
- Captain registration and authentication.
- Captain profile management.
- Availability management.
- Receiving new ride notifications.
- Dispatching rides to waiting captains.

Database: `uber_captain`

Main endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/captain/register` | Register captain |
| POST | `/captain/login` | Captain login |
| GET | `/captain/profile` | Get captain profile |
| GET | `/captain/logout` | Logout |
| PATCH | `/captain/toggle-availability` | Change availability |
| GET | `/captain/new-ride` | Wait for new ride |

The service uses a FIFO pending-request queue to deliver incoming rides to waiting captains.

### 4. Ride Service

**Port:** `3003`

Acts as the ride orchestrator.

Responsibilities:
- Creating new rides.
- Validating passenger and captain authentication.
- Persisting ride information.
- Publishing new ride events.
- Processing ride acceptance.
- Publishing accepted ride events.

Database: `uber_ride`

Main endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/ride/create-ride` | Create ride |
| PUT | `/ride/accept-ride?rideId=<ID>` | Accept ride |

The Ride Service communicates with the User and Captain services through the API Gateway to verify account status without directly accessing their databases.

---

## 🔄 Ride Booking Workflow

The application uses asynchronous messaging to coordinate passenger and captain interactions.

Two RabbitMQ queues are used:

- `new-ride`
- `ride-accepted`

### End-to-End Workflow

**Step 1: Passenger Creates a Ride**

The passenger sends a ride creation request through the frontend.

`POST /ride/create-ride`

The request travels through:

Frontend → ALB → API Gateway → Ride Service.

**Step 2: Authentication and Persistence**

The Ride Service:
- Verifies the passenger JWT.
- Checks the passenger's active account through the User Service.
- Stores the ride in MongoDB Atlas.
- Sets the initial ride status to `requested`.

**Step 3: Publish New Ride Event**

The Ride Service publishes the ride information to the RabbitMQ `new-ride` queue.

Communication uses AMQPS over TLS on port `5671`.

**Step 4: Captain Receives Ride**

The Captain Service consumes messages from the `new-ride` queue.

If a captain is waiting through the long-polling endpoint, the ride is dispatched to that captain.

Otherwise, the ride is temporarily buffered.

**Step 5: Captain Accepts Ride**

The captain clicks the Accept button.

The frontend sends:

`PUT /ride/accept-ride?rideId=<ID>`

The Ride Service validates the captain and updates the ride status to `accepted`.

**Step 6: Publish Ride Accepted Event**

The Ride Service publishes the updated ride information to the `ride-accepted` RabbitMQ queue.

**Step 7: Passenger Receives Notification**

The User Service consumes the `ride-accepted` event.

It matches the event to the corresponding passenger and resolves the passenger's pending long-polling request.

The frontend receives the accepted ride information.

---

## ☁️ AWS Infrastructure

The infrastructure is provisioned using Terraform.

| AWS Service | Purpose |
|---|---|
| Amazon VPC | Isolated networking environment |
| Public Subnets | Host ALB and ECS tasks |
| Private Subnets | Host Amazon MQ |
| Internet Gateway | Internet connectivity |
| Application Load Balancer | Public backend entry point |
| ECS Cluster | Logical grouping of container workloads |
| ECS Fargate | Serverless container execution |
| ECS Task Definitions | Define container configurations |
| ECS Services | Maintain desired running tasks |
| Amazon ECR | Store Docker images |
| AWS Cloud Map | Private service discovery |
| Amazon MQ | Managed RabbitMQ message broker |
| AWS Secrets Manager | Store sensitive credentials |
| AWS IAM | Control AWS permissions |
| Security Groups | Control network traffic |
| Amazon CloudWatch | Centralized container logging |
| Amazon S3 | Host React frontend |
| AWS Systems Manager Parameter Store | Store infrastructure metadata |

### ECS Configuration

Four ECS services are deployed:

| Service | Container Port | CPU | Memory |
|---|---:|---:|---:|
| Gateway | 3000 | 256 | 512 MiB |
| User | 3001 | 256 | 512 MiB |
| Captain | 3002 | 256 | 512 MiB |
| Ride | 3003 | 256 | 512 MiB |

Each service has a desired task count of 1.

### Service Discovery with Cloud Map

Cloud Map provides private DNS-based communication between microservices.

Namespace:

`uber.local`

Service DNS records:

- `gateway.uber.local`
- `user.uber.local`
- `captain.uber.local`
- `ride.uber.local`

Instead of hardcoding container IP addresses, services communicate using DNS names.

For example:

`http://user.uber.local:3001`

This allows services to resolve updated task IP addresses after redeployment.

### Amazon MQ

Amazon MQ runs RabbitMQ inside private subnets.

Configuration:
- Broker engine: RabbitMQ 3.13
- Instance type: `mq.m7g.medium`
- Deployment mode: `SINGLE_INSTANCE`
- Protocol: AMQPS
- Port: `5671`

The broker is not publicly accessible. Only authorized ECS services can communicate with it through security-group rules.

### Secrets Manager

Sensitive configuration values are stored in AWS Secrets Manager.

ECS task definitions reference secret ARNs rather than embedding sensitive credentials directly into container images.

The ECS execution role receives the permissions needed to retrieve and inject these secrets during task startup.

The application task role is kept separate and has no AWS permissions in this implementation.

---

## 📁 Repository Structure

```text
uber-ms-demo/
│
├── micro-services/
│   ├── gateway/
│   │   ├── app.js
│   │   ├── Dockerfile
│   │   └── package.json
│   │
│   ├── user/
│   │   ├── controller/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── service/
│   │   ├── tests/
│   │   ├── server.js
│   │   └── Dockerfile
│   │
│   ├── captain/
│   │   ├── controller/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── service/
│   │   ├── tests/
│   │   ├── server.js
│   │   └── Dockerfile
│   │
│   ├── ride/
│   │   ├── controller/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── service/
│   │   ├── server.js
│   │   └── Dockerfile
│   │
│   └── docker-compose.yml
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   └── utils/
│   ├── package.json
│   └── vite.config.js
│
└── terraform/
    ├── networking.tf
    ├── alb.tf
    ├── security_groups.tf
    ├── ecs.tf
    ├── ecr.tf
    ├── cloud_map.tf
    ├── rabbitmq.tf
    ├── database.tf
    ├── secrets.tf
    ├── iam.tf
    ├── logging.tf
    ├── s3.tf
    └── ...
```

---

## 💻 Local Setup

### Prerequisites

Install the following:

- Node.js 22+
- npm
- Docker Desktop
- Docker Compose
- Git
- MongoDB tools (optional)

### 1. Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd uber-ms-demo
```

### 2. Configure Environment Variables

Create the required environment files for the backend services.

Refer to the Environment Variables section below.

Do not commit `.env` files or credentials.

### 3. Start Backend Services

From the project root:

```bash
docker compose -f micro-services/docker-compose.yml up --build
```

This starts:

- MongoDB
- RabbitMQ
- API Gateway
- User Service
- Captain Service
- Ride Service

Docker Compose provides local service discovery through its bridge network.

### 4. Start Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open:

`http://localhost:5173`

### 5. Access the Application

| Component | Local URL |
|---|---|
| Frontend | http://localhost:5173 |
| API Gateway | http://localhost:3000 |
| User Service | http://localhost:3001 |
| Captain Service | http://localhost:3002 |
| Ride Service | http://localhost:3003 |
| Gateway Health | http://localhost:3000/health |

The backend services should be accessed through the API Gateway from the frontend.

---

## 🔐 Environment Variables

The services use environment variables to configure database connections, authentication, messaging, and inter-service communication.

The following are the main configuration variables used by the application:

| Variable | Description |
|---|---|
| `MONGO_URL` | MongoDB connection string |
| `RABBIT_URL` | RabbitMQ connection URL |
| `JWT_SECRET` | Shared JWT signing secret |
| `BASE_URL` | Base URL used for gateway-based authentication checks |
| `USER_SERVICE_URL` | User Service endpoint |
| `CAPTAIN_SERVICE_URL` | Captain Service endpoint |
| `RIDE_SERVICE_URL` | Ride Service endpoint |
| `CORS_ORIGINS` | Allowed frontend origins |

Local configuration uses Docker service names, for example:

```env
BASE_URL=http://gateway:3000
USER_SERVICE_URL=http://user:3001
CAPTAIN_SERVICE_URL=http://captain:3002
RIDE_SERVICE_URL=http://ride:3003
```

For AWS deployment, service endpoints are configured using Cloud Map DNS names.

**Note:** Provide your own database credentials, RabbitMQ credentials, and JWT secret. Never publish actual secret values in GitHub.

---

## 🏗️ Terraform Deployment

Terraform provisions the AWS infrastructure required to run the application.

### Prerequisites

- AWS Account
- AWS CLI configured with appropriate permissions
- Terraform installed
- Docker installed
- MongoDB Atlas account

### 1. Configure AWS Credentials

```bash
aws configure
```

Verify:

```bash
aws sts get-caller-identity
```

### 2. Initialize Terraform

```bash
cd terraform
terraform init
```

### 3. Validate Configuration

```bash
terraform validate
terraform fmt -check
```

### 4. Review Infrastructure Changes

```bash
terraform plan
```

### 5. Provision Infrastructure

After reviewing the plan and configuring all required Terraform variables:

```bash
terraform apply
```

Terraform provisions the required networking, IAM roles, security groups, ECR repositories, ECS resources, Cloud Map namespace, Amazon MQ broker, Secrets Manager secrets, CloudWatch log groups, and S3 hosting resources.

### 6. Build and Push Docker Images

Build each microservice image and push it to its corresponding ECR repository.

Authenticate Docker with ECR:

```bash
aws ecr get-login-password --region <AWS_REGION> |
docker login --username AWS --password-stdin <AWS_ACCOUNT_ID>.dkr.ecr.<AWS_REGION>.amazonaws.com
```

Build and push each service using its corresponding Dockerfile and ECR repository.

### 7. Deploy Frontend

Build the React application:

```bash
cd frontend
npm install
npm run build
```

Upload the production build to the S3 website bucket:

```bash
aws s3 sync dist/ s3://<YOUR_FRONTEND_BUCKET>/ --delete
```

The frontend can then be accessed through the S3 static website endpoint.

**Important:** Exact Terraform variable names and deployment outputs depend on the repository configuration. Configure the required values before applying the infrastructure.

---

## 🧪 Testing

The project includes automated tests for the long-polling implementations using Node.js's built-in test runner.

### User Service Tests

```bash
cd micro-services/user
node --test tests/longPoll.test.js
```

### Captain Service Tests

```bash
cd micro-services/captain
node --test tests/longPoll.test.js
```

### Tested Scenarios

- Successful ride-event delivery.
- HTTP 204 when the long-polling timeout expires.
- Event delivery after a client reconnects.
- Aborted connection cleanup.
- Timer and listener cleanup.
- FIFO buffering.
- Buffer expiration using TTL.
- Duplicate delivery prevention.
- RabbitMQ acknowledgement and rejection handling.

The project includes 9 User Service tests and 7 Captain Service tests, for a total of 16 long-polling unit tests.

---

## 🔒 Security Considerations

The application implements multiple security mechanisms:

1. **JWT Authentication:** Authenticates passengers and captains.
2. **Password Hashing:** Uses bcrypt with 10 salt rounds.
3. **Token Blacklisting:** Uses MongoDB TTL indexes to expire blacklisted tokens.
4. **Secrets Manager:** Keeps application credentials outside container images.
5. **IAM Separation:** Separates ECS execution permissions from application task permissions.
6. **Security Groups:** Restricts traffic between infrastructure components.
7. **Private Message Broker:** Keeps Amazon MQ inside private subnets.
8. **TLS Database Connections:** Uses MongoDB Atlas TLS-enabled connection strings.
9. **AMQPS:** Encrypts RabbitMQ communication in transit.
10. **CORS Allowlist:** Restricts browser access to configured frontend origins.
11. **Non-root Containers:** Runs application processes using the non-root Node.js user.
12. **ECR Image Scanning:** Enables image scanning on push.

---

## 🧠 Key Engineering Decisions

| Decision | Reason |
|---|---|
| ECS Fargate instead of EKS | Avoids Kubernetes control-plane and cluster-management overhead. |
| RabbitMQ instead of SQS/SNS | Maintains AMQP compatibility between local Docker and AWS. |
| MongoDB Atlas M0 | Provides a free external database tier and independent service databases. |
| Cloud Map instead of hardcoded IPs | Automatically resolves changing ECS task IP addresses. |
| Long-polling instead of WebSockets | Provides near-real-time updates without additional WebSocket infrastructure. |
| Public ECS subnets instead of NAT Gateway | Reduces infrastructure costs while security groups restrict inbound traffic. |
| S3 static website hosting | Provides simple frontend hosting without managing frontend servers. |
| Separate databases | Preserves data ownership between microservices. |
| Terraform | Makes infrastructure repeatable, version-controlled, and reproducible. |
| Docker Compose | Provides a local environment with similar service communication patterns to AWS. |

---

## ⚠️ Known Limitations

This project is a functional cloud architecture demonstration, not a fully production-hardened ride-sharing platform.

The following limitations are acknowledged:

1. **HTTP Deployment:** The demo uses HTTP for the S3 website and ALB. Production deployment should use HTTPS with CloudFront, ACM, and an HTTPS-enabled ALB.
2. **Single-Task Limitation:** User and Captain services use in-memory long-polling buffers. Horizontal scaling requires shared event state, such as Redis Pub/Sub.
3. **Amazon MQ Availability:** The demo uses a single-instance broker. Production deployments should consider multi-AZ high availability.
4. **Ride Acceptance:** The current implementation needs stronger atomic ride-acceptance handling to prevent concurrent acceptance conflicts.
5. **Logout Handling:** The logout implementation needs a Bearer-token fallback for cross-origin authentication.
6. **Terraform State:** Sensitive values can be stored in Terraform state. Production should use an encrypted remote backend with appropriate access controls.

---

## 🔮 Future Improvements

Potential improvements for a production-oriented version:

- Introduce Redis Pub/Sub for distributed event delivery.
- Implement horizontal ECS task scaling.
- Add multi-AZ Amazon MQ deployment.
- Implement atomic ride acceptance and captain assignment.
- Introduce HTTPS using CloudFront and AWS Certificate Manager.
- Move Terraform state to encrypted S3 with KMS locking controls.
- Add distributed tracing using AWS X-Ray or OpenTelemetry.
- Introduce CI/CD using GitHub Actions.
- Add integration and end-to-end testing.
- Improve observability with metrics and alerting.

---

## 🎯 Learning Outcomes

This project demonstrates practical implementation of:

- Microservices architecture and service boundaries.
- Synchronous and asynchronous communication.
- Message queues and event-driven architecture.
- Docker containerization and Docker Compose.
- AWS networking, VPCs, and subnet design.
- ECS Fargate container orchestration.
- Application Load Balancing.
- Service discovery using AWS Cloud Map.
- IAM roles and least-privilege access.
- Secure configuration management.
- Infrastructure as Code using Terraform.
- Application logging and monitoring.
- Cost-aware cloud architecture decisions.

---

## 👨‍💻 Project

**Project Name:** Uber Microservices on AWS

**Repository:** `uber-ms-demo`

**Architecture:** Event-Driven Microservices

**Deployment:** AWS ECS Fargate

**Infrastructure:** Terraform

**Local Environment:** Docker Compose

---

*Built to explore real-world microservices architecture, asynchronous communication, container orchestration, and cloud infrastructure automation on AWS.*