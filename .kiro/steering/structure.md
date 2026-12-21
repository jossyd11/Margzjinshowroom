# Structure
apps/web (storefront + /admin), functions/, packages/shared (schemas, money,
pricing, order-state-machine), packages/core (server-only services, stores,
payment providers; thin wrappers in apps/web API routes and functions/ call it),
firebase/ (rules + indexes), tests/.
Shared logic lives in packages/shared and is imported by both web and functions.
Name files in kebab-case, components in PascalCase.
