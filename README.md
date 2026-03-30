FTIR Viewer / Filter
--------------------

Simple viewer and filtering for FTIR data

Can be used at https://restite.org/ftir

Functionality
-------------

- Reads CSV files of format
  -`Wavenumber (1/cm), Absorbance`

- Filters "fringing" using a bandreject filter
- Write CSV files with original data and filtered data
  -`Wavenumber (1/cm), Absorbance, Absorbance (filtered)`
  - Includes a header with filtering metadata

Uses
----

- scipy_signal - https://github.com/savage13/scipy_signal
  - Javascript version
- fftpack - https://github.com/savage13/fftpack
  - Javascript version

License
-------
BSD 2-clause license


