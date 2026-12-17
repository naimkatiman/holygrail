Methodology
===========

Every figure is conditional on the supplied observations and configured assumptions. A signal describes an idea. A quote can show that a level was reached. A broker statement records a reported trade. These are different kinds of evidence.

Data conventions
----------------

Internally timestamps are UTC milliseconds. Candle timestamps are opening times. The import offset applies only to rows without an explicit timezone. It is fixed for a file. Split a file if the broker changed its clock during the period.

Midpoint candles need a modeled spread. Tick rows with both bid and ask contain their own spread. Fees and slippage remain separate modeling choices. A basis point is 0.01 percent. R is the result relative to the planned entry-to-stop distance. A cumulative sum of R does not represent an account balance.

The research tools do not reconstruct missing history, infer human intent, guarantee fills or recommend investments. The initial samples are artificial. A valid file or matching digest cannot authenticate its author or prove that every past signal was included.
