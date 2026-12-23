:::dialog id="new-request-modal" title="New Roadmap Request"
:::form id="new-request-form" action="/api/items" method="POST"
:::input id="n-title" name="title" label="Title" placeholder="e.g. SSO / SAML enterprise login" required="true"
:::grid-2
:::input id="n-requester" name="requester" label="Requester / Customer" placeholder="e.g. Acme Corp or Platform Team"
:::select id="n-cat" name="category" label="Category" options="Feature,Bug,DX,Performance,Security"
:::
:::grid-2
:::select id="n-pri" name="priority" label="Priority" options="medium:Medium,high:High,critical:Critical,low:Low"
:::select id="n-mile" name="milestone" label="Target Milestone" options="Q1 2026,Q2 2026,Backlog"
:::
:::textarea id="n-desc" name="description" label="Specification & Business Impact" placeholder="Describe customer impact, acceptance criteria, or reproduction steps..."
:::between
:::badge label="Shortcut: press N anywhere"
:::button type="submit" variant="primary" size="sm" label="Submit Request"
:::
:::
:::

:::dialog id="item-modal" title="Request Details"
:::form id="modal-edit-form" action="/api/items" method="POST"
:::input id="m-title" name="title" label="Title" required="true"
:::grid-2
:::input id="m-requester" name="requester" label="Requester / Customer" placeholder="e.g. Enterprise Customer"
:::select id="m-cat" name="category" label="Category" options="Feature,Bug,DX,Performance,Security"
:::select id="m-pri" name="priority" label="Priority" options="critical:Critical,high:High,medium:Medium,low:Low"
:::select id="m-status" name="status" label="Stage" options="planned:Planned,in-progress:In Progress,shipped:Shipped"
:::
:::select id="m-mile" name="milestone" label="Target Milestone" options="Q1 2026,Q2 2026,Backlog"
:::textarea id="m-desc" name="description" label="Specification & Business Impact"
:::between
:::badge id="m-meta" label="ID"
:::row
:::button id="m-delete-btn" type="button" variant="danger" size="sm" label="Delete"
:::button type="submit" variant="primary" size="sm" label="Save Changes"
:::
:::
:::
:::sep
### Activity & Updates
:::mount id="m-comments" placeholder="No updates yet."
:::form id="modal-comment-form" action="/api/items" method="POST"
:::row
:::input id="m-comment-input" name="comment" placeholder="Post a status update or engineering note..." required="true"
:::button type="submit" size="sm" label="Post"
:::
:::
:::
