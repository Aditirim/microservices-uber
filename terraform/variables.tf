variable "aws_region" {
  description = "AWS region to deploy the Uber microservices stack into."
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Base project name used for consistent resource naming."
  type        = string
  default     = "uber-ms"
}

variable "environment" {
  description = "Deployment environment label (e.g., dev, demo, prod)."
  type        = string
  default     = "demo"
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC."
  type        = string
  default     = "10.0.0.0/16"
}

variable "cloud_map_namespace" {
  description = "Private DNS namespace registered in AWS Cloud Map for internal service discovery."
  type        = string
  default     = "uber.local"
}

variable "image_tag" {
  description = "Docker image tag deployed across all four ECR repositories."
  type        = string
  default     = "latest"
}

variable "extra_cors_origins" {
  description = "Additional allowed CORS origins for the API Gateway (S3 website URL and localhost:5173 are included automatically)."
  type        = list(string)
  default     = []
}

variable "fargate_cpu" {
  description = "Fargate task CPU units for each microservice (256 = 0.25 vCPU)."
  type        = number
  default     = 256
}

variable "fargate_memory" {
  description = "Fargate task memory in MiB for each microservice."
  type        = number
  default     = 512
}

variable "gateway_desired_count" {
  description = "Desired ECS task count for API Gateway."
  type        = number
  default     = 1
}

variable "user_desired_count" {
  description = "Desired ECS task count for User service (keep 1 unless long-polling is refactored out of process memory)."
  type        = number
  default     = 1
}

variable "captain_desired_count" {
  description = "Desired ECS task count for Captain service (keep 1 unless long-polling is refactored out of process memory)."
  type        = number
  default     = 1
}

variable "ride_desired_count" {
  description = "Desired ECS task count for Ride service."
  type        = number
  default     = 1
}

variable "log_retention_days" {
  description = "CloudWatch Logs retention period in days."
  type        = number
  default     = 7
}

variable "rabbitmq_instance_type" {
  description = "Amazon MQ for RabbitMQ instance type (note: mq.t3.micro is deprecated)."
  type        = string
  default     = "mq.m7g.medium"
}

variable "rabbitmq_engine_version" {
  description = "Amazon MQ RabbitMQ engine version."
  type        = string
  default     = "3.13"
}

variable "rabbitmq_username" {
  description = "Admin/application username for Amazon MQ RabbitMQ (avoid guest)."
  type        = string
  sensitive   = true
}

variable "rabbitmq_password" {
  description = "Password for Amazon MQ RabbitMQ (min 12 chars, no commas/colons/equals)."
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.rabbitmq_password) >= 12 && !can(regex("[,:=]", var.rabbitmq_password))
    error_message = "rabbitmq_password must be at least 12 characters and must not contain commas, colons, or equals signs."
  }
}

variable "jwt_secret" {
  description = "Shared JWT signing secret used by user, captain, and ride services."
  type        = string
  sensitive   = true
}

variable "mongo_url_user" {
  description = "MongoDB Atlas connection string for the user service database."
  type        = string
  sensitive   = true

  validation {
    condition     = startswith(var.mongo_url_user, "mongodb+srv://") && !can(regex("(tls|ssl)=false", lower(var.mongo_url_user)))
    error_message = "mongo_url_user must use mongodb+srv:// and must not disable TLS."
  }
}

variable "mongo_url_captain" {
  description = "MongoDB Atlas connection string for the captain service database."
  type        = string
  sensitive   = true

  validation {
    condition     = startswith(var.mongo_url_captain, "mongodb+srv://") && !can(regex("(tls|ssl)=false", lower(var.mongo_url_captain)))
    error_message = "mongo_url_captain must use mongodb+srv:// and must not disable TLS."
  }
}

variable "mongo_url_ride" {
  description = "MongoDB Atlas connection string for the ride service database."
  type        = string
  sensitive   = true

  validation {
    condition     = startswith(var.mongo_url_ride, "mongodb+srv://") && !can(regex("(tls|ssl)=false", lower(var.mongo_url_ride)))
    error_message = "mongo_url_ride must use mongodb+srv:// and must not disable TLS."
  }
}
