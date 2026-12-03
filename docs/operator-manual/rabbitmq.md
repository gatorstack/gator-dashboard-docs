# Установка Managed RabbitMQ

Подготовьте Kubernetes 1.32+, Crossplane 2.4+, cert-manager 1.21+, Gator Dashboard и StorageClass с динамическим провижинингом. CNI должен применять `NetworkPolicy`. Режим Cluster требует три доступные для планирования ноды. При выборе трёх зон требуется по одной подходящей ноде в каждой зоне.

Установите оператор после cert-manager. Укажите целевой Kubernetes context и путь к полученному архиву Gator Helm.

```sh
kubectl --context "$GATOR_CONTEXT" apply -f https://github.com/rabbitmq/cluster-operator/releases/download/v2.23.3/cluster-operator.yml
kubectl --context "$GATOR_CONTEXT" -n rabbitmq-system rollout status deployment/rabbitmq-cluster-operator
helm upgrade --install gator-rabbitmq "$RABBITMQ_CHART" \
  --kube-context "$GATOR_CONTEXT" --namespace gator-dashboard --wait
kubectl --context "$GATOR_CONTEXT" wait --for=condition=Established --timeout=120s \
  xrd/rabbitmqclusters.rabbitmq.gatorstack.dev
kubectl --context "$GATOR_CONTEXT" -n gator-dashboard get product rabbitmq
```

Укажите `profile.clusterEnabled=false`, если площадка предназначена для заказов Single-node. Значения `profile.zones` должны совпадать с `topology.kubernetes.io/zone` реальных нод, а `profile.storageClasses` сопоставляет варианты формы с установленными StorageClass. Дисковое шифрование, репликация хранилища и доступность PVC зависят от этих классов. Перед публикацией каждого класса проверьте, что он создаёт тома во всех предлагаемых зонах.

Если площадка поддерживает внешний доступ, настройте `profile.publicDomain`, при необходимости `profile.loadBalancerClass` и контроллер DNS. Балансировщик должен сохранять IP клиента при `externalTrafficPolicy: Local` и соблюдать указанные диапазоны источников. Публичный Service передаёт AMQPS. DNS-запись из `status.publicEndpoint` должна указывать на `status.publicAddress`. Используйте автоматическую запись через ExternalDNS или настройте её в DNS платформы. Для подключения к AMQPS клиенты импортируют CA соответствующего заказа.

## Доступ к секрету

Назначьте продуктовую роль в namespace проекта. Для выдачи credentials и доверенного CA укажите точные имена Secret, дочернего RabbitmqCluster и ConfigMap из `status.connectionSecretRef.name`, `status.brokerRef.name` и `status.caConfigMapName`. Замените примеры имён и группу `project-app-admins` действующими значениями.

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: rabbitmq-credentials
  namespace: demo-project
rules:
- apiGroups: ['']
  resources: [secrets]
  resourceNames: [default-user-secret]
  verbs: [get]
- apiGroups: [rabbitmq.com]
  resources: [rabbitmqclusters]
  resourceNames: [broker-name]
  verbs: [get]
- apiGroups: ['']
  resources: [configmaps]
  resourceNames: [broker-ca]
  verbs: [get]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: rabbitmq-credentials
  namespace: demo-project
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: rabbitmq-credentials
subjects:
- apiGroup: rbac.authorization.k8s.io
  kind: Group
  name: project-app-admins
```

ConfigMap из `status.caConfigMapName` содержит только открытый CA. Его можно смонтировать в клиентское приложение. Перед ротацией доверенного CA доставьте новый trust bundle потребителям. Срок жизни CA контролирует cert-manager, а сохранённые после удаления PVC обслуживает администратор хранилища. Перед удалением Helm release сохраните данные и удалите или перенесите заказы. XRD и служебные ресурсы входят в этот release.

Если заказ долго остаётся в состоянии **Настраивается**, проверьте события XR и дочерних ресурсов, доступность нод, PVC, статусы сертификатов и оператора. Для публичного режима также проверьте выделенный адрес Service и DNS.

[Заказ и подключение](../user-guide/rabbitmq.md) · [Справочник API](../reference/rabbitmq.md)
