# Установка Managed Redis

Нужны Helm, Kubernetes с ValidatingAdmissionPolicy и поддержкой NetworkPolicy
в CNI, Crossplane 2.x, установленный Gator Dashboard и StorageClass с
динамической выдачей ReadWriteOnce томов. Определите целевой контекст
Kubernetes и namespace каталога Dashboard. Чарт Managed Redis поставляется
в [отдельном репозитории Gator Redis](https://github.com/gatorstack/gator-redis).

Установите OpsTree Redis Operator 0.27.0, если его ещё нет. Если оператор уже
установлен, проверьте его версию, RBAC, DNS домен и feature gates.

```sh
kubectl --context "$CONTEXT" cluster-info
helm upgrade --install redis-operator redis-operator \
  --repo https://ot-container-kit.github.io/helm-charts --version 0.27.0 \
  --kube-context "$CONTEXT" -n redis-operator --create-namespace \
  --set rbac.aggregate=false \
  --set featureGates.GenerateConfigInInitContainer=true \
  --set featureGates.AvoidCommandLinePassword=true
kubectl --context "$CONTEXT" -n redis-operator rollout status deployment/redis-operator
```

Установите продукт из полученного комплекта Gator Redis.

```sh
helm upgrade --install gator-redis ./chart \
  --kube-context "$CONTEXT" -n gator-dashboard
kubectl --context "$CONTEXT" wait crd/redisclusters.redis.gatorstack.dev \
  --for=condition=Established --timeout=120s
kubectl --context "$CONTEXT" get functions.pkg.crossplane.io
```

Ожидаются здоровые функции `gator-redis-go-templating` и `gator-redis-auto-ready`.
Если используются уже установленные функции, отключите `functions.install`
и задайте их имена в `functions.goTemplating` и `functions.autoReady`.
`storageClasses` добавляет классы дисков в форму. Значение по умолчанию выбирает
кластерный StorageClass. `clusterDomain` должен совпадать с DNS доменом Kubernetes
и настройкой оператора. При изменении namespace или имени SA оператора укажите
`operatorIdentity` и `operatorPodName`. `crossplaneIdentity` задаёт SA Crossplane,
который управляет Composition binding.

## Роли и подключение

Выдайте `redis.editor` для создания и редактирования кластеров и `redis.owner`
для удаления. `redis.auditor` и `redis.viewer` дают чтение. Чтобы делегировать
подключение, узнайте имя Secret и выдайте точечный доступ `get` к нему.

```sh
secret="$(kubectl --context "$CONTEXT" -n my-project get \
  redisclusters.redis.gatorstack.dev my-cache \
  -o jsonpath='{.status.connectionSecretRef.name}')"
test -n "$secret"
kubectl --context "$CONTEXT" -n my-project create role my-cache-connection \
  --verb=get --resource=secrets --resource-name="$secret"
kubectl --context "$CONTEXT" -n my-project create rolebinding my-cache-connection \
  --role=my-cache-connection --user=app-owner
```

## Эксплуатация

Для диагностики проверьте условия XR, Deployment проверки подключения, PVC и
статус CR оператора в проекте. Состояние RDB-копий проверяйте по Job, созданным
CronJob. Сохраняйте копии за пределами PVC заказа, если они должны пережить его
удаление. Для Redis Cluster каталог копии содержит карту Redis Cluster и RDB
каждого primary. Восстановление требует отдельной процедуры для выбранной
топологии. Каждый заказ с TLS получает собственный CA, планируйте замену
сертификатов до истечения пятилетнего срока.

Топологии используют Kubernetes DNS и адреса внутри Kubernetes. Public IP,
OpenStack VPC, WebSQL, KMS, автоскейлинг и окна обслуживания в этом пакете
отсутствуют. Для отказоустойчивости между физическими узлами нужны несколько
узлов Kubernetes и подходящий StorageClass.
