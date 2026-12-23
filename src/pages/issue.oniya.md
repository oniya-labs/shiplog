---
title: Issue Details — ShipLog
---
:::between
:::button id="issue-back-btn" size="sm" variant="ghost" href="#/" label="Back to Roadmap"
:::row
:::badge id="issue-key-badge" label="SHIP" variant="accent"
:::button id="issue-copy-link" size="sm" variant="ghost" label="Copy Link"
:::button id="issue-upvote-btn" size="sm" label="0"
:::
:::

:::mount id="issue-breadcrumb"
:::mount id="issue-stepper"

:::grid-2
:::card id="issue-main-card" title="Loading issue..."
:::form id="issue-detail-form" action="/api/items" method="POST"
:::input id="d-title" name="title" label="Title" required="true"
:::textarea id="d-desc" name="description" label="Specification & Business Impact"
:::grid-2
:::input id="d-requester" name="requester" label="Requester / Customer"
:::input id="d-owner" name="owner" label="Engineering Owner" placeholder="e.g. Core Team"
:::
:::grid-2
:::select id="d-cat" name="category" label="Category" options="Feature,Bug,DX,Performance,Security"
:::select id="d-pri" name="priority" label="Priority" options="critical:Critical,high:High,medium:Medium,low:Low"
:::select id="d-status" name="status" label="Stage" options="planned:Planned,in-progress:In Progress,shipped:Shipped"
:::select id="d-mile" name="milestone" label="Target Milestone" options="Q1 2026,Q2 2026,Backlog"
:::
:::between
:::badge id="d-meta" label="Created"
:::row
:::button id="d-delete-btn" type="button" variant="danger" size="sm" label="Delete Issue"
:::button type="submit" variant="primary" size="sm" label="Save Changes"
:::
:::
:::
:::

:::card title="Activity & Engineering Updates" desc="Post progress updates, customer notes, or release blockers."
:::mount id="d-comments" placeholder="No updates yet."
:::form id="issue-comment-form" action="/api/items" method="POST"
:::row
:::input id="d-comment-input" name="comment" placeholder="Write an update or comment..." required="true"
:::button type="submit" variant="primary" size="sm" label="Post Update"
:::
:::
:::
:::
