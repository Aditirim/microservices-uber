# 1. Public Application Load Balancer Security Group (only public entry point)
resource "aws_security_group" "alb" {
  name        = "${local.name_prefix}-alb-sg"
  description = "Allow public HTTP traffic to Gateway ALB"
  vpc_id      = aws_vpc.main.id

  ingress {
    description = "Public HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${local.name_prefix}-alb-sg"
  }
}

# 2. Gateway ECS Service Security Group (accepts traffic only from ALB and Ride auth middleware)
resource "aws_security_group" "gateway" {
  name        = "${local.name_prefix}-gateway-sg"
  description = "Allow port 3000 from ALB and internal backend services"
  vpc_id      = aws_vpc.main.id

  egress {
    description = "Allow outbound to backend services, ECR, Secrets Manager, and CloudWatch"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${local.name_prefix}-gateway-sg"
  }
}

# 3. Backend Microservices Security Group (user, captain, ride)
resource "aws_security_group" "backend" {
  name        = "${local.name_prefix}-backend-sg"
  description = "Allow internal traffic from Gateway only to ports 3001-3003"
  vpc_id      = aws_vpc.main.id

  egress {
    description = "Allow outbound to Amazon MQ, MongoDB Atlas, Gateway, ECR, Secrets Manager, and CloudWatch"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${local.name_prefix}-backend-sg"
  }
}

# Separate SG rules avoid cyclic dependencies between ALB, gateway, and backend SGs
resource "aws_vpc_security_group_egress_rule" "alb_to_gateway" {
  security_group_id            = aws_security_group.alb.id
  description                  = "Forward HTTP from ALB to Gateway port 3000 only"
  from_port                    = 3000
  to_port                      = 3000
  ip_protocol                  = "tcp"
  referenced_security_group_id = aws_security_group.gateway.id
}

resource "aws_vpc_security_group_ingress_rule" "gateway_from_alb" {
  security_group_id            = aws_security_group.gateway.id
  description                  = "HTTP from ALB to Gateway"
  from_port                    = 3000
  to_port                      = 3000
  ip_protocol                  = "tcp"
  referenced_security_group_id = aws_security_group.alb.id
}

resource "aws_vpc_security_group_ingress_rule" "gateway_from_backend" {
  security_group_id            = aws_security_group.gateway.id
  description                  = "Internal HTTP from Ride auth middleware (BASE_URL) to Gateway"
  from_port                    = 3000
  to_port                      = 3000
  ip_protocol                  = "tcp"
  referenced_security_group_id = aws_security_group.backend.id
}

resource "aws_vpc_security_group_ingress_rule" "backend_from_gateway" {
  for_each = {
    user    = 3001
    captain = 3002
    ride    = 3003
  }

  security_group_id            = aws_security_group.backend.id
  description                  = "Allow Gateway to reach ${each.key} on port ${each.value}"
  from_port                    = each.value
  to_port                      = each.value
  ip_protocol                  = "tcp"
  referenced_security_group_id = aws_security_group.gateway.id
}

# 4. Amazon MQ Security Group (private AMQPS access from backend services only)
resource "aws_security_group" "rabbitmq" {
  name        = "${local.name_prefix}-rabbitmq-sg"
  description = "Allow AMQPS (5671) from backend ECS services only"
  vpc_id      = aws_vpc.main.id

  ingress {
    description     = "AMQPS TLS from backend services"
    from_port       = 5671
    to_port         = 5671
    protocol        = "tcp"
    security_groups = [aws_security_group.backend.id]
  }

  egress {
    description = "Outbound within VPC"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = [var.vpc_cidr]
  }

  tags = {
    Name = "${local.name_prefix}-rabbitmq-sg"
  }
}
