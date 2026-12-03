# API Managed Kafka

Продукт использует namespaced Crossplane XR `KafkaCluster`
в API `kafka.gatorstack.dev/v1alpha1`.

| Поле `spec` | Назначение |
| --- | --- |
| `topology` | `single-node` или `cluster` |
| `cluster.coordination` | `combined` или `dedicated`; учитывается для Cluster |
| `cluster.brokers` | От 3 до 12 брокеров для dedicated; в combined всегда 3 |
| `version` | Kafka 4.2.2 или 4.3.1 |
| `environment` | `PRESTABLE` или `PRODUCTION` |
| `brokerCPU`, `brokerMemoryGiB` | Запросы вычислительных ресурсов на брокер |
| `storageClass`, `storageGiB` | Kubernetes StorageClass и размер PVC на брокер |
| `zones` | Допустимые Kubernetes зоны, пустой список — автоматическое размещение |
| `publicAccess`, `allowedCIDRs` | Опциональный внешний listener и разрешённые IPv4 CIDR |
| `maintenance` | `scheduled`, `day`, `hourUTC` для ротации сертификатов |
| `settings` | Создание топиков, параметры логов и брокеров |
| `deletionProtection` | Защита удаления, по умолчанию включена |
| `description`, `tags` | Описание и пользовательские метки |

В dedicated режиме поля `controllerCPU`, `controllerMemoryGiB` и
`controllerStorageGiB` внутри `cluster` задают ресурсы каждой из трёх
реплик KRaft-контроллера. В status публикуются фаза, адреса bootstrap,
метаданные подключения и список групп KafkaNodePool.
