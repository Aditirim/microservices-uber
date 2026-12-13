resource "aws_service_discovery_private_dns_namespace" "main" {
  name        = var.cloud_map_namespace
  description = "Private DNS namespace for internal Uber microservices communication"
  vpc         = aws_vpc.main.id
}

resource "aws_service_discovery_service" "services" {
  for_each = local.service_ports

  name = each.key

  dns_config {
    namespace_id = aws_service_discovery_private_dns_namespace.main.id

    dns_records {
      ttl  = 10
      type = "A"
    }

    routing_policy = "MULTIVALUE"
  }

  health_check_custom_config {
    failure_threshold = 1
  }
}
