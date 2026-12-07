# Проекты и квоты

Проект состоит из namespace и объекта `Project` с фиксированным именем `project`.
Для управляемых проектов включите `projectProvisioning.enabled` в значениях Helm чарта Dashboard и укажите установленную Composition в `projectProvisioning.defaultComposition`. Включите этот профиль в список `projectProvisioning.compositions`. Прежние профили оставьте в списке, пока ими пользуются действующие проекты. Консоль создаёт namespace, канонический Project и ProjectProvisioning. Кнопка создания доступна пользователю с правом create на namespaces. Для завершения операции также требуются get целевой Composition, get namespace и права get/create на Project и ProjectProvisioning. Консоль проверяет их от имени вошедшего пользователя.

При включённом каталоге ролей стандартные viewer, editor и owner через RoleBinding проекта могут прочесть состояние `ProjectProvisioning/project` на главной. Это право действует в namespace назначения. Оно разрешает только get объекта с именем `project`. Для совместимой роли `projectviewer` при включённом провижининге это же право задаёт `rbac.standardRoles[].readProjectProvisioning: true`. Если значения Helm переопределяют список `standardRoles`, укажите параметр в записи этой роли.

Для проекта, созданного и управляемого оператором вручную, можно применить следующий манифест:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: team-a
---
apiVersion: dashboard.gatorstack.dev/v1alpha1
kind: Project
metadata:
  name: project
  namespace: team-a
spec:
  name: Команда A
  description: Сервисы команды A
```

```sh
oc --context "$GATOR_CONTEXT" apply -f project.yaml
oc --context "$GATOR_CONTEXT" -n team-a get projects.dashboard.gatorstack.dev
```

Изменяйте отображаемое название в `spec.name`. Не переименовывайте объект:
CRD и webhook требуют `metadata.name: project`. Другой Project в этом namespace
создать нельзя. Доступ выдаётся отдельным [RoleBinding](rbac.md).

## Настроить квоту

Установите [Gator Quotas](quotas.md), создайте ClusterQuotaTemplate с правилами
по нужным GVK, затем добавьте к namespace аннотацию:

```sh
oc --context "$GATOR_CONTEXT" annotate namespace team-a quotas.gatorstack.dev/use-quotas=true
oc --context "$GATOR_CONTEXT" -n team-a get quotas.quotas.gatorstack.dev
```

Контроллер копирует подходящие шаблоны и ставит quota-copied=true. Дождитесь
этого маркера перед созданием ресурсов. Последующие изменения шаблонов не
переписывают существующие Quota; лимиты проекта меняются явно администратором.
Home / Квоты показывает план/факт, резервы и остаток из Quota.status.
Права get/list/watch Quota выдаются проектным RoleBinding.

## Удаление проекта

У управляемого проекта профиль задаёт политику очистки облачных ресурсов. Убедитесь, что заказы удалены, до подтверждения удаления на главной. Для удаления создателю нужны patch/delete на namespace, delete на ProjectProvisioning и права чтения каталога, заказов и их владельцев. После проверки заказов консоль закрывает создание ресурсов в проекте и повторяет проверку. Профиль должен завершить очистку зависимостей при Foreground-удалении ProjectProvisioning. Затем консоль удаляет namespace с проверкой его UID. После удаления дочерних ресурсов штатный сборщик мусора Kubernetes снимает с уже удаляемого ProjectProvisioning собственный финализатор `foregroundDeletion`. Для этого действия используется отдельное правило admission, которое сохраняет профиль проекта и остальные финализаторы. Каждый новый проект получает отдельное техническое имя и область истории биллинга.

В ревизии управляемой Composition с включённой очисткой OpenStack контроллер проверяет UID проекта и namespace, а также отсутствие пользовательских ресурсов в тенанте. Перед удалением тенанта из Keystone он сбрасывает региональные квоты Compute, Block Storage и Network и проверяет результат через административные API. Для незанятой стандартной группы безопасности контроллер сверяет UUID и ревизию. При изменённых правилах, занятой группе или конфликте ревизии удаление приостанавливается. Причина доступна в `status` соответствующего `ProjectRegionCleanup`. Действующие проекты с ручным выбором ревизии сохраняют настройки своей Composition.


Если провайдер при очистке создаёт служебную запись, укажите её в Helm-параметре `projectProvisioning.teardownCreateRules`. Например, следующая запись разрешает контроллеру создать объект учёта использования подключения в удаляемом проекте.

```yaml
projectProvisioning:
  teardownCreateRules:
    - serviceAccountNamespace: platform-operators
      serviceAccountName: cloud-backend-controller
      apiGroup: infra.example.org
      version: v1beta1
      resource: providerconfigusages
```

Укажите точные имя и namespace сервисной учётной записи, группу API, версию и имя ресурса во множественном числе. Правило разрешает только CREATE основного ресурса. Права RBAC контроллеру выдаются отдельно. Если при обновлении провайдера меняется имя его сервисной учётной записи, замените имя и в этом правиле. Параметр `teardownWriters` даёт указанным в нём контроллерам исключение для всех типов ресурсов.

Для проекта, созданного вручную, удаление объекта Project убирает проект из обнаружения консоли, но не удаляет
namespace и его ресурсы. Удаление namespace удаляет его namespaced-объекты.
Планируйте очистку нагрузок, PVC и резервных копий отдельно от удаления записи
проекта. История биллинга не удаляется вместе с исходным CR.
