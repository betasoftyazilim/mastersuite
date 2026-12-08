# SOLID PRINCIPLES RULES

## OBJECT-ORIENTED & MODULAR DESIGN INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **S — Single Responsibility (SRP):** Every class/module has one clear reason to change; separate HTTP transport, domain logic, and persistence cleanly.
2. **O — Open/Closed (OCP):** Extend behavior via composition, strategy interfaces, or plugins rather than modifying stable core switch/if-else chains.
3. **L — Liskov Substitution (LSP):** Subtypes must honor base contracts (preconditions not strengthened, postconditions not weakened, no unexpected `NotImplementedError`).
4. **I — Interface Segregation (ISP):** Prefer small, role-specific interfaces over fat god-interfaces that force consumers to implement unused methods.
5. **D — Dependency Inversion (DIP):** High-level domain policies depend on abstractions (ports/interfaces), not concrete DB/HTTP/SDK implementations; inject dependencies via constructors.
6. **Pragmatism Over Over-Engineering:** Apply abstractions only when real variation or testability demands it (YAGNI); never wrap a single-use function in 4 layers of factories.
7. **Verification:** Review module boundaries and dependency directions before finalizing architectural changes.
