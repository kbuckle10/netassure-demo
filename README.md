# NetAssure Demo

A static multi-vendor network health and service assurance portfolio dashboard using fictional telemetry only.

## Dashboard

Once GitHub Pages is enabled from `main` / `(root)`, open https://kbuckle10.github.io/netassure-demo/.

- Explore the bundled synthetic device fixtures.
- Import a compatible synthetic NetAssure v1 JSON file (up to 2 MiB).
- On HTTPS browsers with IndexedDB and Web Crypto, save up to 20 distinct synthetic datasets, select historical imports and clear local history.
- Import time is separate from capture time. History is browser-local and may be evicted.
- No Python backend, SSH collection, or operational SQLite is deployed.

**Never import production captures, credentials, or confidential information.** A synthetic marker is not proof of sanitization. This is a public demonstration, not an operational monitoring service.

The private operational application is maintained separately. Only reviewed static frontend assets and fictional fixtures are published here; no private Git history is imported.

GitHub Pages portfolio demonstration enabled.

## Phase 2 — findings and comparisons

Priority Findings combine reported interface health, associated alarm messages, directional utilization, CRC increases, CPU and memory readings, thermal limits, hardware state and redundancy evidence. Illustrative CPU/memory warning and critical thresholds are 80% and 95%; directional bandwidth warning is 90%. Findings are not proof of service impact. Interface grouping is not root-cause correlation.

The comparison panel uses the nearest strictly earlier, unambiguous UTC collection timestamp for the same device ID, name and model, never import order. CRC differences require matching interface and capacity; lower counters are reported as possible reset/wrap, not negative errors. Alarm matching prefers an explicit stable alarmId scoped to the interface, otherwise exact message, with a narrow compatibility mapping for the two original synthetic maintenance error-down messages. Duplicate identities are flagged as ambiguous rather than paired arbitrarily; absence does not prove clearance. Missing or ambiguous timestamps disable comparison. Use the three fictional test snapshots to review the results.

### Interface evidence

Optional synthetic port fields: adminStatus (up/down/unknown), operStatus (up/down/error-down/unknown), protocolStatus (up/down/unknown), intent.role (active/standby/reserved/unused/decommissioned/unknown). The legacy state field remains required and must agree with operStatus (error-down maps to down). Legacy imports without administrative evidence remain unknown, not inferred from link down. The bundled fixture contains invented role assignments and state examples. Availability policy is separate from reported health and does not establish service impact. Intent is supplied by JSON, not yet editable in the UI.

### Validated health checks and troubleshooting

The health-check module evaluates synthetic resource readings, observed hardware, temperature thresholds, active interface intent, comparable CRC changes, M-LAG evidence and alarm records. Missing evidence remains unknown. SNMP delivery and service reachability are not tested. Interface troubleshooting offers possible causes, manual read-only command suggestions and copy support; it never connects to a device. Verify command support and access before use. This is a demo policy, not vendor-certified assurance.

### Dynamic redundancy evidence

Optional device.redundancy objects mlag, lacp and stp use configured true, false or null (unknown). Explicit false must not contradict positive records. LACP groups list local port, expected active membership, nominal capacityMbps and Selected/Unselected/Unknown state; STP lists port, role and state. Legacy M-LAG topology remains supported. Missing evidence is unknown, not absence. STP observed roles are not a complete topology validation. Selected capacity excludes unknown members and is not measured throughput. The four bundled fictional device profiles demonstrate different technology combinations. No independent peer or service reachability is inferred. VRRP, stacking and ECMP are not yet assessed.

### Modeled service impact

Optional `device.services` contains fictional service names, minimum available paths and named paths of interface or LACP resources. Path resources are AND dependencies and paths are counted against the configured minimum. References must exist; overlapping local physical members within a service are rejected to avoid double-counting paths. Interface availability requires explicit admin/oper/protocol up; STP discarding is standby, not confirmed forwarding. Missing or contradictory evidence remains unknown. An available LACP path may still have degraded capacity. Service assessments indicate modeled local path availability, potential degradation or potential impact, never confirmed end-to-end reachability or customer outages. Common device and remote failure domains are not independently modeled.

### Historical interface and device KPIs

Import timestamped synthetic snapshots with the same device id, name and model, then select KPI history. Interface series use matching port name and capacity. Device series include CPU, memory, storage, per-sensor temperature and alarm counts. Optional nonnegative integer port fields `inputErrors`, `outputErrors`, `inputDiscards`, `outputDiscards` and optional `counterEpoch` support counter comparisons. Lower counters, changed epochs, missing observations and duplicate timestamps produce unknown deltas or gaps. Collection timestamps, not import timestamps, determine ordering; future captures are excluded from the selected view. Counter increases are counts, not rates, and an unobserved reset cannot be ruled out. The bundled aggregate history is distinct from imported snapshot history. No live collection is performed.

### PSU electrical readings

Optional hardware fields `voltageV`, `currentA`, `ratedWatts` and existing `watts` are reported values. Rated utilization uses actual watts divided by positive rated watts; absent readings remain unknown. Summed power is partial when any reported PSU lacks watts. Historical PSU series use comparable imported snapshots. Voltage is not necessarily mains voltage; no unsupported voltage thresholds or redundancy conclusions are applied. Bundled readings are fictional.

### Multi-domain device verdict

The synthetic overview uses the highest severity across interface health and availability, observed resource readings, hardware, environmental sensors, redundancy and alarm evidence. Explicit not-applicable checks are excluded; unknown evidence prevents an all-normal verdict but does not override confirmed warning or critical findings. Click the verdict or domain to view the matching records and follow gold-ring evidence navigation. The port counters retain their reported-health basis. Service impact and unimplemented routing protocol assessments remain separate. The private operational release is unchanged.
