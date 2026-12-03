# RedisCluster

`redis.gatorstack.dev/v1alpha1` → `RedisCluster`. Один namespaced ресурс на
кластер. Он использует Composition `gator-redis`.

```yaml
apiVersion: redis.gatorstack.dev/v1alpha1
kind: RedisCluster
metadata:
  name: app-cache
  namespace: my-project
spec:
  topology: single-node
  version: '8.2'
  cpuMilli: 500
  memoryMiB: 512
  persistent: true
  storageGiB: 2
  tls: true
  evictionPolicy: allkeys-lru
  deletionProtection: true
```

| Поле `spec` | Назначение |
| --- | --- |
| `topology` | `single-node`, `sentinel` или `redis-cluster` |
| `shards`, `replicasPerShard` | Для Redis Cluster. По умолчанию 3 и 1 |
| `version` | Линия Redis 8.2 или 7.2. По умолчанию 8.2 |
| `cpuMilli`, `memoryMiB` | Ресурсы одного узла Redis |
| `storageClass`, `storageGiB`, `persistent` | Класс, размер диска на узел и включение персистентности |
| `tls`, `sentinelAuth` | TLS и аутентификация Sentinel. По умолчанию включены |
| `evictionPolicy`, `maxMemoryPercent`, `clientTimeout`, `databases` | Настройки Redis; Redis Cluster использует БД 0 |
| `slowlogThresholdMicros`, `slowlogMaxLength`, `keyspaceNotifications` | Диагностика и уведомления Redis |
| `backupEnabled`, `backupTimeUTC`, `backupRetentionDays`, `backupStorageGiB` | Ежедневные RDB. При включении по умолчанию 21:00 UTC, 7 дней, 5 ГиБ |
| `environment`, `description`, `tags` | Метаданные заказа |
| `deletionProtection` | Защищает от DELETE. По умолчанию `true` |

`status.endpoint` и `status.port` указывают точку подключения.
`status.connectionSecretRef.name` ссылается на Secret в namespace кластера.
`status.conditions` показывает результат согласования и проверки готовности.
