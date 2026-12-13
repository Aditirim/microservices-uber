# Uber Microservices on AWS

A containerized Uber-like ride booking application built using
Node.js microservices and deployed on AWS ECS Fargate.

## Architecture

- React + Vite frontend
- Node.js microservices
- Docker
- Amazon ECS Fargate
- Amazon ECR
- Application Load Balancer
- Amazon MQ (RabbitMQ)
- MongoDB Atlas
- AWS Cloud Map
- Terraform for Infrastructure as Code
- Amazon CloudWatch
- AWS Secrets Manager

## Microservices

- API Gateway
- User Service
- Captain Service
- Ride Service

## Project Structure

- `frontend/` - React frontend
- `micro-services/` - Backend microservices
- `terraform/` - AWS infrastructure