resource "aws_ecs_cluster" "main" {
  name = "${local.name_prefix}-cluster"

  setting {
    name  = "containerInsights"
    value = "disabled"
  }
}

# 1. User Service Task Definition & Service (DesiredCount = 1 due to in-memory EventEmitter long polling)
resource "aws_ecs_task_definition" "user" {
  family                   = "${local.name_prefix}-user"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = var.fargate_cpu
  memory                   = var.fargate_memory
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  container_definitions = jsonencode([
    {
      name      = "user"
      image     = "${aws_ecr_repository.services["user"].repository_url}:${var.image_tag}"
      essential = true
      portMappings = [
        {
          containerPort = 3001
          hostPort      = 3001
          protocol      = "tcp"
        }
      ]
      environment = [
        { name = "PORT", value = "3001" }
      ]
      secrets = [
        { name = "MONGO_URL", valueFrom = aws_secretsmanager_secret.mongo_url_user.arn },
        { name = "RABBIT_URL", valueFrom = aws_secretsmanager_secret.rabbit_url.arn },
        { name = "JWT_SECRET", valueFrom = aws_secretsmanager_secret.jwt_secret.arn }
      ]
      healthCheck = {
        command     = ["CMD-SHELL", "node -e \"fetch('http://localhost:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\""]
        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 20
      }
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.services["user"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "user" {
  name            = "${local.name_prefix}-user"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.user.arn
  desired_count   = var.user_desired_count
  launch_type     = "FARGATE"

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.backend.id]
    assign_public_ip = true
  }

  service_registries {
    registry_arn = aws_service_discovery_service.services["user"].arn
  }

  depends_on = [
    aws_mq_broker.rabbitmq,
    aws_secretsmanager_secret_version.mongo_url_user,
    aws_secretsmanager_secret_version.rabbit_url,
    aws_secretsmanager_secret_version.jwt_secret,
    aws_iam_role_policy_attachment.ecs_task_execution_managed,
    aws_iam_role_policy.ecs_read_secrets
  ]
}

# 2. Captain Service Task Definition & Service (DesiredCount = 1 due to in-memory pendingRequests array)
resource "aws_ecs_task_definition" "captain" {
  family                   = "${local.name_prefix}-captain"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = var.fargate_cpu
  memory                   = var.fargate_memory
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  container_definitions = jsonencode([
    {
      name      = "captain"
      image     = "${aws_ecr_repository.services["captain"].repository_url}:${var.image_tag}"
      essential = true
      portMappings = [
        {
          containerPort = 3002
          hostPort      = 3002
          protocol      = "tcp"
        }
      ]
      environment = [
        { name = "PORT", value = "3002" }
      ]
      secrets = [
        { name = "MONGO_URL", valueFrom = aws_secretsmanager_secret.mongo_url_captain.arn },
        { name = "RABBIT_URL", valueFrom = aws_secretsmanager_secret.rabbit_url.arn },
        { name = "JWT_SECRET", valueFrom = aws_secretsmanager_secret.jwt_secret.arn }
      ]
      healthCheck = {
        command     = ["CMD-SHELL", "node -e \"fetch('http://localhost:3002/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\""]
        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 20
      }
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.services["captain"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "captain" {
  name            = "${local.name_prefix}-captain"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.captain.arn
  desired_count   = var.captain_desired_count
  launch_type     = "FARGATE"

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.backend.id]
    assign_public_ip = true
  }

  service_registries {
    registry_arn = aws_service_discovery_service.services["captain"].arn
  }

  depends_on = [
    aws_mq_broker.rabbitmq,
    aws_secretsmanager_secret_version.mongo_url_captain,
    aws_secretsmanager_secret_version.rabbit_url,
    aws_secretsmanager_secret_version.jwt_secret,
    aws_iam_role_policy_attachment.ecs_task_execution_managed,
    aws_iam_role_policy.ecs_read_secrets
  ]
}

# 3. Ride Service Task Definition & Service
resource "aws_ecs_task_definition" "ride" {
  family                   = "${local.name_prefix}-ride"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = var.fargate_cpu
  memory                   = var.fargate_memory
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  container_definitions = jsonencode([
    {
      name      = "ride"
      image     = "${aws_ecr_repository.services["ride"].repository_url}:${var.image_tag}"
      essential = true
      portMappings = [
        {
          containerPort = 3003
          hostPort      = 3003
          protocol      = "tcp"
        }
      ]
      environment = [
        { name = "PORT", value = "3003" },
        { name = "BASE_URL", value = "http://gateway.${var.cloud_map_namespace}:3000" }
      ]
      secrets = [
        { name = "MONGO_URL", valueFrom = aws_secretsmanager_secret.mongo_url_ride.arn },
        { name = "RABBIT_URL", valueFrom = aws_secretsmanager_secret.rabbit_url.arn },
        { name = "JWT_SECRET", valueFrom = aws_secretsmanager_secret.jwt_secret.arn }
      ]
      healthCheck = {
        command     = ["CMD-SHELL", "node -e \"fetch('http://localhost:3003/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\""]
        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 20
      }
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.services["ride"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "ride" {
  name            = "${local.name_prefix}-ride"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.ride.arn
  desired_count   = var.ride_desired_count
  launch_type     = "FARGATE"

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.backend.id]
    assign_public_ip = true
  }

  service_registries {
    registry_arn = aws_service_discovery_service.services["ride"].arn
  }

  depends_on = [
    aws_mq_broker.rabbitmq,
    aws_secretsmanager_secret_version.mongo_url_ride,
    aws_secretsmanager_secret_version.rabbit_url,
    aws_secretsmanager_secret_version.jwt_secret,
    aws_iam_role_policy_attachment.ecs_task_execution_managed,
    aws_iam_role_policy.ecs_read_secrets
  ]
}

# 4. API Gateway Task Definition & Service (public entry via ALB)
resource "aws_ecs_task_definition" "gateway" {
  family                   = "${local.name_prefix}-gateway"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = var.fargate_cpu
  memory                   = var.fargate_memory
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  container_definitions = jsonencode([
    {
      name      = "gateway"
      image     = "${aws_ecr_repository.services["gateway"].repository_url}:${var.image_tag}"
      essential = true
      portMappings = [
        {
          containerPort = 3000
          hostPort      = 3000
          protocol      = "tcp"
        }
      ]
      environment = [
        { name = "PORT", value = "3000" },
        { name = "USER_SERVICE_URL", value = "http://user.${var.cloud_map_namespace}:3001" },
        { name = "CAPTAIN_SERVICE_URL", value = "http://captain.${var.cloud_map_namespace}:3002" },
        { name = "RIDE_SERVICE_URL", value = "http://ride.${var.cloud_map_namespace}:3003" },
        {
          name = "CORS_ORIGINS"
          value = join(",", compact(concat([
            "http://${aws_s3_bucket_website_configuration.frontend.website_endpoint}",
            "http://localhost:5173"
          ], var.extra_cors_origins)))
        }
      ]
      healthCheck = {
        command     = ["CMD-SHELL", "node -e \"fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\""]
        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 15
      }
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.services["gateway"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "gateway" {
  name                              = "${local.name_prefix}-gateway"
  cluster                           = aws_ecs_cluster.main.id
  task_definition                   = aws_ecs_task_definition.gateway.arn
  desired_count                     = var.gateway_desired_count
  launch_type                       = "FARGATE"
  health_check_grace_period_seconds = 60

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.gateway.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.gateway.arn
    container_name   = "gateway"
    container_port   = 3000
  }

  service_registries {
    registry_arn = aws_service_discovery_service.services["gateway"].arn
  }

  depends_on = [
    aws_lb_listener.http,
    aws_iam_role_policy_attachment.ecs_task_execution_managed,
    aws_ecs_service.user,
    aws_ecs_service.captain,
    aws_ecs_service.ride
  ]
}
