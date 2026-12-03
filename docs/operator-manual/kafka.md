# Установка Managed Kafka

Managed Kafka поставляется из отдельного приватного репозитория
`gatorstack/gator-kafka`. Нужны Kubernetes 1.32+, Crossplane 2.x,
установленный каталог Gator Dashboard и Strimzi 1.3.0 с API
`kafka.strimzi.io/v1`. Разрешите Strimzi наблюдать namespaces проектов.

Установите Helm-чарт из полученного комплекта в namespace каталога Dashboard:

```sh
helm upgrade --install gator-kafka ./chart \
  --kube-context "$GATOR_CONTEXT" --namespace gator-dashboard \
  --values kafka-values.yaml

kubectl --context "$GATOR_CONTEXT" wait xrd/kafkaclusters.kafka.gatorstack.dev \
  --for=condition=Established --timeout=2m
kubectl --context "$GATOR_CONTEXT" wait \
  function/gator-kafka-go-templating function/gator-kafka-auto-ready \
  --for=condition=Healthy --timeout=3m
```

Пример `kafka-values.yaml`:

```yaml
storageClasses: [network-ssd]
projectNamespaces: [data-platform]
zones: [zone-a, zone-b, zone-c]
spreadAcrossHosts: true
allowPublicAccess: false
```

Укажите существующие StorageClass. `zones` должны совпадать с метками
`topology.kubernetes.io/zone` на Kubernetes-узлах. Каждый Kafka node pool
раскладывается по разным хостам при `spreadAcrossHosts: true`. Для установки
с несколькими операторами Strimzi используйте непересекающиеся namespaces.
Если второй оператор установлен с `createGlobalResources=false`, укажите его
namespace в `strimziSharedOperatorNamespace`. Чарт свяжет его ServiceAccount
с общими ClusterRole Strimzi.

Если платформа выдаёт внешний IP, открывайте `allowPublicAccess` только после
проверки `loadBalancerSourceRanges` как для bootstrap, так и для каждого
брокера. Для внутренней изоляции нужен CNI с поддержкой NetworkPolicy и
включённая генерация NetworkPolicy в Strimzi.

Роли `kafka.auditor`, `kafka.viewer`, `kafka.editor` и `kafka.owner`
назначаются через RoleBinding проекта. Они дают доступ к кластеру и метаданным
подключения. Выдавайте `get` на два конкретных Secret отдельной Role и
RoleBinding, если пользователь должен увидеть пароль и CA. Имена Secret
видны в `KafkaCluster.status.connection`.

При диагностике сравните `KafkaCluster.status.conditions` с состоянием
`Kafka`, `KafkaNodePool`, `KafkaUser` и PVC в namespace проекта. В режиме с
выделенными KRaft-контроллерами проверьте отдельную группу из трёх контроллеров.
Окно обслуживания применяется к автоматически планируемой ротации сертификатов.
Планируйте изменения параметров и ресурсов брокеров отдельно.

Версия 0.1 поддерживает KRaft. Для Schema Registry, Kafka REST API, Kafka UI
и автоматического увеличения дисков нужны отдельные компоненты.
