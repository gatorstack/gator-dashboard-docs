---
title: История операций XR
---

## Конфигурация

History — отдельный сервис с ClickHouse, не Kubernetes CRD. Источники выбираются
по совпадению served Namespaced XRD и изменяемого ProductResource с Namespaced /
CurrentProject. Selector каталога применяется к основному XR. Наличие controller
ownerReference, composition-resource-name, composite label на другой ресурс либо
claim-name исключает dependent XR. Собственный composite label основного XR
не мешает записи пользовательских изменений и удаления после reconcile.
Native CR, IAM, reveal, status и dry-run не являются источниками истории заказов.

ProductResource.spec.history.fields задаёт точные JSON Pointers, title и showValues.
По умолчанию diff обходит business spec по XRD schema, а эта настройка уточняет
подпись/маскировку. False запрещает значения также для вложенных полей. Metadata
labels/annotations требуют явного поля. Sensitive paths, writeOnly, format=password
и x-history-sensitive скрываются независимо от showValues. System/Crossplane поля
и result.ignorePaths исключены. Лимиты: 64 leaf changes, 512 байт скаляр, 8 KB
проекция; diffTruncated обозначает усечение. Отсутствие значения отличается от
JSON null; пустые массивы и объекты также сохраняют факт добавления/удаления.
Непрозрачные JSON-поля без типа показывают только путь, без значений.

ProductResource.spec.history.result переопределяет default lifecycle установки:
success/failure conditions (type/status/reasons), matches (desiredPath/observedPath),
observedGenerationCondition/path, ignorePaths и timeoutSeconds до 86400.
Ready предыдущего поколения не доказывает результат. Без lifecycle — Unknown.

## Привязка UI

```yaml
schema:
  inline:
    type: object
    x-dashboard-view: order-history
```

Карточка XR использует detail section `renderer: order-history`; запрос всегда
прикреплён к UID текущего заказа. Главная страница включает блок декларативно:

```yaml
x-dashboard-view: project-overview
x-dashboard-overview:
  sections:
  - {renderer: order-history, title: Последние действия}
```

Тот же view может использовать любая ProductPage, включая аудит.
Для поэтапного обновления пакетов прежнее имя activity-history принимается как
алиас нового представления. Оно всегда читает ClickHouse, не старый Kubernetes API. Никаких
продуктовых GVK или полей в generic Dashboard renderer нет.

## Запись и API

GET `/api/projects/{namespace}/operations`: id, uid, actor, operation, outcome, product,
resource, search, days, limit, continue. Ответ items/continue/retentionDays.
Сервисный путь `/v1/projects/{namespace}/operations` имеет ту же семантику и
проверяет caller Kubernetes token. Фильтр id выбирает одну операцию внутри
текущего проекта, в том числе для обновления открытой карточки независимо от
фильтров списка. Внутренний changedAfter фильтрует фактическую
запись по RFC3339Nano для incremental consumers.

| Поле | Смысл |
| --- | --- |
| id / auditID | Идемпотентный ключ операции и исходный Audit-ID |
| occurredAt / updatedAt | Время API запроса и последнего результата |
| actor / authenticatedActor | Эффективный и исходный аутентифицированный субъект |
| projectUID | Проверенная lineage проекта |
| operation | create, update, delete |
| target | apiVersion, kind, namespace, name, uid |
| changes | path/title/before/after/redacted; значения JSON scalars в строках |
| outcome | InProgress, Succeeded, Failed, Unknown, Superseded |
| apiCode / reason | Отдельный ответ API и основание результата XR |
| diffTruncated | Часть diff опущена из-за лимита |

Tracking/полные объекты/Secret data в query API не возвращаются. Удалённые ресурсы
не владеют записью: журнал живёт до CH TTL. Namespace reuse не раскрывает записи
предыдущего Project UID. Admission закрепляет актуальный UID проекта при запросе,
поэтому новый проект не ждёт обновления каталога и не получает старую lineage.
Все страницы/фильтры проходят одинаковую авторизацию.
