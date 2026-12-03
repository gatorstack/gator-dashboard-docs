# API Managed Kafka

Один заказ представлен namespaced `KafkaCluster` из
`kafka.gatorstack.dev/v1alpha1`.

| Поле `spec` | Назначение |
| --- | --- |
| `topology` | `single-node` или `cluster` |
| `coordination` | `combined` или `dedicated`, применяется к Cluster |
| `brokersPerZone` | Число брокеров на зону в выделенном режиме. Суммарно от 3 до 12 |
| `region`, `networkRef` | Регион OpenStack и закреплённый UID сети проекта |
| `placement[]` | Зона и закреплённый UID подсети в ней |
| `brokerFlavorRef`, `controllerFlavorRef` | Имена и UID флейворов в каталоге Compute |
| `storageType`, `storageGiB` | Тип Cinder и размер диска на брокер |
| `controllerStorageType`, `controllerStorageGiB` | Тип и размер диска выделенного контроллера |
| `securityGroups[]` | Группы источников частного трафика к брокерам |
| `publicAccess`, `allowedCIDRs` | Внешний listener и разрешённые IPv4 CIDR |
| `version` | Kafka 4.2.2 или 4.3.2 |
| `environment` | `PRESTABLE` или `PRODUCTION` |
| `settings` | Настройки топиков, хранения и размера сообщений |
| `description`, `tags`, `deletionProtection` | Описание, метки и защита удаления |

В `status.hosts` доступны OpenStack instance ID, зона, роли и адреса ВМ.
В `status.privateBootstrap` и `status.publicBootstrap` передаются адреса
брокеров. `status.connectionSecretRef.name` содержит имя Secret заказа.
