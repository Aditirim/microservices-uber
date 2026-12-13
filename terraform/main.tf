data "aws_caller_identity" "current" {}

data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  name_prefix = "${var.project_name}-${var.environment}"
  azs         = slice(data.aws_availability_zones.available.names, 0, 2)

  service_ports = {
    gateway = 3000
    user    = 3001
    captain = 3002
    ride    = 3003
  }
}
