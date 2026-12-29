# The paper daily working report

One sheet per site per date, day and night shifts together. Source: a filled sheet shown by the owner (site name, figures; machine numbers replaced by letters).

| Paper column | Meaning | In the app |
|---|---|---|
| VEHICLE NO | Machine name or short registration | choose a register machine or vehicle type |
| Vehicle Category (new app field) | Own or Hire | required per vehicle per daily report |
| HSD | Litres issued | `litres` |
| SMR / CMR | Start and closing meter reading | `start_meter`, `close_meter` |
| HRS/KLM | Closing minus start, hours or km | calculated `run` |
| TRIPS, TONNAGE | Loads moved | per line; day and night totals on the report |
| REMARKS | Work done; drilling noted as holes x feet | `remarks`, `holes`, `hole_depth_ft` |
| HSD DETAILS | Opening, received, used, balance | stock block, all but received calculated |

## Worked example (historical paper sheet; use as a stock calculation test case)

The original paper sheet did not record Own/Hire, so no category is inferred. Its historical welding line remains readable; new entries require a vehicle.
| Line | Litres | Start | Close | Run | Trips | Tonnes |
|---|---|---|---|---|---|---|
| Mobile crusher | 450 | 412.04 | 418.25 | 6.21 h | | |
| Compressor (18 holes x 33 ft = 594 ft) | 300 | 4876.7 | 4894.4 | 17.7 h | | |
| Excavator A (no start reading) | 250 | | 18.0 | 18.0 h typed | | |
| Excavator B | 310 | 10990.4 | 11008.2 | 17.8 h | | |
| Tipper A | 100 | 53899 | 53932 | 33 km | 23 | 579.520 |
| Tipper B | 100 | 44412 | 44449 | 37 km | 24 | 618.250 |
| Tipper C | 100 | 2778.1 | 2811.3 | 33.2 km | 25 | 647.060 |
| Camper | 20 | | | | | |
| No machine: welding | 20 | | | | | |

Opening 500, received 1650, used **1650**, balance **500**. Trips **72**, tonnage **1844.830**; day 35 trips / 902.840, night 37 trips / 941.990.

## Open questions for the owner
- The excavator with no start reading shows "18.0" as closing and as hours. Read here as hours worked with a missing meter.
- Are tipper readings km (read here) or hours?
