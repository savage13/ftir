
import Chart from 'chart.js/auto'
import zoomPlugin from 'chartjs-plugin-zoom';

import { butter_bandrej_filtfilt, freqz_zpk, butter, arange } from './scipy_signal.js'
import { fft, fftfreq } from './fftpack.js'

import { verticalLinePlugin } from './verticalLine'

import { make_draggable } from './drag'

import { throttle } from 'throttle-typescript';

function $(x: string) { return document.querySelector(x) }

const C = $('#c') as HTMLCanvasElement
const ctx = C.getContext('2d')
//const body = $('body')

let data: any = {}
let chart: Chart = null
let chart_freq: Chart = null

Chart.register(zoomPlugin);

function interp(x: number[], x0: number[], y0: number[]): number[] {
    if (x0.length == 0 || x.length == 0 || y0.length == 0) {
        return []
    }
    let n0 = x0.length
    let y = []
    for (let i = 0; i < x.length; i++) {
        if (x[i] <= x0[0]) {
            y.push(y0[0])
        } else if (x[i] >= x0[n0 - 1]) {
            y.push(y0[n0 - 1])
        } else {
            for (let k = 0; k < x0.length - 1; k++) {
                if (x[i] >= x0[k] && x[i] <= x0[k + 1]) {
                    y.push(y0[k] + (y0[k + 1] - y0[k]) / (x0[k + 1] - x0[k]) * (x[i] - x0[k]))
                }
            }
        }
    }
    return y
}

function csv_parse(txt: string): any {
    let rows = []
    const lines = txt.split(/[\n\r]/)
    for (let line of lines) {
        line = line.trim()
        if (line.length == 0) {
            continue
        }
        if (line[0] == "#") {
            continue
        }
        let v = line.split(",").map(z => parseFloat(z))
        rows.push(v)
    }
    return rows
}



async function init(input: any[], filename: string): Promise<any> {
    if (!ctx) {
        return
    }
    let div = ctx.canvas.parentElement
    if (!div) {
        return
    }
    let rect = div.getBoundingClientRect()

    const w = rect.width - 40
    const h = rect.height - 40
    ctx.canvas.width = w
    ctx.canvas.height = h

    let x = input.map((row: any) => row[0])
    let y = input.map((row: any) => row[1])
    let dk = []
    for (let i = 0; i < x.length - 1; i++) {
        dk.push(x[i + 1] - x[i])
    }
    let dk0 = Math.min(...dk)
    let k0 = Math.min(...x)
    let k1 = Math.max(...x)
    //let A0 = Math.min(...y)
    //let A1 = Math.max(...y)

    k0 = x.at(0)
    k1 = x.at(-1)

    if (k0 > k1 && dk0 < 0.0) { // inverted x-axis
        [k0, k1] = [k1, k0];
        dk0 = -dk0
        x.reverse()
        y.reverse()
    }
    let k = arange(k0, k1 + dk0, dk0)
    let A = interp(k, x, y)

    // x,y - original data
    // k, A - interpolated, evenly spaced data
    // dk0 - interpolated sampling
    return { x, y, k, A, dk0, filename }
}

async function main(input: any[], filename: string) {
    data = await init(input, filename)
    const xmin = data.x[0]
    const xmax = data.x.at(-1)

    const lines = [
        ['CO3 2-', 1430],
        ['CO3 2-', 1515],
        ['H2O M', 1630],
        ['H2O T', 3530],
        ['OH- M', 4500],
        ['H2O M', 5200],
    ]
    //const borderColor = 'lightgray'
    //const showLine = true
    chart = new Chart(C, {
        type: 'scatter',
        data: {
            //datasets: Object.entries(lines).map(([label, x]) => {
            //    return { label, data: [{x, y: 0},{x, y: 2}], borderColor, showLine }
            //})
        },
        plugins: [verticalLinePlugin],
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    display: true,
                    reverse: $('#xreversed').checked,
                    title: { display: true, text: "Wavenumber (1/cm)", font: { size: 18 } },
                    min: xmin,
                    max: xmax,
                },
                y: {
                    display: true,
                    title: { display: true, text: "Relative Absorbance", font: { size: 18 } }
                },
            },
            animation: { duration: 0 },
            plugins: {
                zoom: {
                    pan: {
                        enabled: true,
                        mode: 'x',
                        onPan: ({ chart }) => { set_limits(chart.getZoomedScaleBounds().x) }

                    },
                    zoom: {
                        wheel: { enabled: true, },
                        pinch: { enabled: true },
                        mode: 'x',
                        onZoom: ({ chart }) => { set_limits(chart.getZoomedScaleBounds().x) }
                    },
                    limits: { x: { min: xmin, max: xmax, } }
                },
                verticalLinePlugin: { lines: lines, color: 'darkgray', width: 2, }
            }
        }
    })

    chart_freq = new Chart($('#freqplot'), {
        type: 'scatter',
        data: {},
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 0 },
            scales: {
                x: {
                    display: true,
                    type: 'logarithmic',
                    title: { display: true, text: "Wavenumber period (1/cm)", font: { size: 12 } }
                },
                y: {
                    display: true,
                    type: 'linear',
                    title: { display: true, text: "Absorbance Amplitude (dA/df)", font: { size: 12 } }
                }
            },
            plugins: {
                zoom: {
                    pan: {
                        enabled: true,
                        mode: 'x',
                        //onPan: ({ chart }) => { }
                    },
                    zoom: {
                        wheel: { enabled: true, },
                        pinch: { enabled: true },
                        mode: 'x',
                        //onZoom: ({ chart }) => { }
                    },
                    limits: { x: {} }
                },
            }
        }
    })

    set_limits({ min: xmin, max: xmax })
    update(null)
}

function set_limits(vals: any) {
    const k0 = $('#k0') as HTMLInputElement
    const k1 = $('#k1') as HTMLInputElement
    const k0_label = $('#k0_label')
    const k1_label = $('#k1_label')
    if (!k0 || !k1 || !k1_label || !k0_label)
        return
    k0.value = parseInt(vals.min)
    k1.value = parseInt(vals.max)
    k0_label.textContent = vals.min.toFixed(0)
    k1_label.textContent = vals.max.toFixed(0)
}

function chart_dataset_find(chart: Chart, label: string): number {
    return chart.data.datasets.findIndex((d: any) => d.label == label)
}

let el_limits = [$('#k0'), $('#k1'), $('#k0_label'), $('#k1_label')]
async function update(ev: any) {
    if (ev) {
        ev.preventDefault()
        ev.stopPropagation()
    }
    let cut0_value = parseFloat($('#cut0').value)
    $('#cut0_label').textContent = `${cut0_value.toFixed(2)}`

    let width_value = parseFloat($('#width').value)
    $('#width_label').textContent = `${width_value.toFixed(2)}`

    let k0_value = parseFloat($('#k0').value)
    $('#k0_label').textContent = `${k0_value.toFixed(0)}`

    let k1_value = parseFloat($('#k1').value)
    $('#k1_label').textContent = `${k1_value.toFixed(0)}`

    $('#cut0_label').value = cut0_value.toFixed(1)
    $('#width_label').value = width_value.toFixed(1)
    $('#k0_label').value = k0_value.toFixed(1)
    $('#k1_label').value = k1_value.toFixed(1)

    if (k0_value >= k1_value) {
        return
    }

    //const k0 = $('#k0')
    //const k1 = $('#k1')
    const update_limits = (ev && ev.target && el_limits.includes(ev.target))
    const update_filter = (ev && ev.target && (ev.target == $('#cut0') || ev.target == $('#width') || ev.target == $('#spectrum_flat')))


    let { x, y, k, A, dk0 } = data

    let idx = chart_dataset_find(chart, "raw data")
    if (idx < 0) {
        const raw_data = {
            label: 'raw data', data: merge(x, y),
            fill: false, pointStyle: false, showLine: true, cubicInterpolationMode: 'monotone', hidden: true,
            borderColor: 'darkgray', backgroundColor: 'rgba(64,64,64,0.5)',
            order: 10,
        }
        chart.data.datasets.push(raw_data)
    }

    idx = chart_dataset_find(chart, "input data")
    if (idx < 0) {
        const input_data = {
            label: "input data", data: merge(k, A),
            fill: false, pointStyle: false, showLine: true, cubicInterpolationMode: 'monotone',
            borderColor: 'rgba(0,0,0)', backgroundColor: 'rgba(0,0,0,0.5)',
            order: 5,
        }
        chart.data.datasets.push(input_data)
    }

    let width = width_value
    let xcut0 = cut0_value
    let fs = 1 / dk0
    let order = 2
    $('#msg').textContent = ""
    $('#msg').style.padding = 0
    const cutoffs = [1 / (xcut0 + width), 1 / (xcut0 - width)]
    if (cutoffs[0] < 1e-8 || cutoffs[1] < 1e-8) {
        console.log('cutoff too small', cutoffs)
        $('#msg').textContent = `Filter too large ${1 / cutoffs[1]} ${1 / cutoffs[2]} `
        $('#msg').style.padding = "0.25em"
        return
    }
    if (cutoffs[0] > fs / 2 || cutoffs[1] > fs / 2) {
        console.log('cutoff too large', cutoffs, fs / 2)
        $('#msg').textContent = `Filter too small ${1 / cutoffs[1]} ${1 / cutoffs[0]} (> ${(2 / fs).toFixed(2)})`
        $('#msg').style.padding = "0.25em"
        return
    }

    let Af = butter_bandrej_filtfilt(A, cutoffs, fs, order)

    idx = chart_dataset_find(chart, "filtered data")
    const filtered_data = {
        label: "filtered data", data: merge(k, Af),
        fill: false, pointStyle: false, showLine: true, cubicInterpolationMode: 'monotone',
        borderColor: 'rgba(255,64,64,1)', backgroundColor: 'rgba(255,64,64,0.5)',
        order: 1,
    }
    if (idx < 0) {
        chart.data.datasets.push(filtered_data)
    } else {
        chart.data.datasets[idx] = filtered_data
    }
    idx = chart_dataset_find(chart, "filtered data")

    chart.update()
    if (update_limits) {
        await chart.zoomScale('x', { min: k0_value, max: k1_value }, 'hide')
    }

    //
    // Frequency Specturm Chart
    //

    let Amin, Amax
    let npts
    idx = chart_dataset_find(chart_freq, "filtered data")
    if (update_filter || idx < 0) {
        // Spectrum of Filtered data
        let input_freq_data2f = create_spectrum_data(Af, dk0, "filtered data", [255, 0, 0, 1])
        if (idx < 0) {
            chart_freq.data.datasets.push(input_freq_data2f)
        } else {
            chart_freq.data.datasets[idx] = input_freq_data2f
        }
    }

    idx = chart_dataset_find(chart_freq, "input data")
    if (update_filter || idx < 0) {
        let input_freq_data2 = create_spectrum_data(A, dk0, "input data", [0, 0, 0, 0.5])
        if (idx < 0) {
            chart_freq.data.datasets.push(input_freq_data2)
        } else {
            chart_freq.data.datasets[idx] = input_freq_data2
        }
        //chart_freq.update()
        Amin = Math.min(...input_freq_data2.data.map((v: any) => v.y).filter((v: any) => v))
        Amax = Math.max(...input_freq_data2.data.map((v: any) => v.y).filter((v: any) => v))
        npts = input_freq_data2.data.length
    }

    idx = chart_dataset_find(chart_freq, "filter")
    if (update_filter || idx < 0) {
        let corners = cutoffs
        let input_freq_data = filter_response(order, corners, npts, fs, Amin, Amax, [0, 128, 0, 1])
        if (idx < 0) {
            chart_freq.data.datasets.push(input_freq_data)
        } else {
            chart_freq.data.datasets[idx] = input_freq_data
        }
    }
    chart_freq.options.scales.y.min = Amin
    chart_freq.options.scales.y.max = Amax
    chart_freq.update()
}
function merge(x: number[], y: number[]) {
    return x.map((_, i) => { return { x: x[i], y: y[i] } })
}


function create_spectrum_data(y: number[], dt: number, label: string, rgba: number[]) {
    let Y = fft(y)
    const n = y.length
    let freq = fftfreq(n, dt).filter((v: any) => v >= 0)
    let YA = []
    for (let i = 0; i < n * 2; i += 2) {
        YA.push(Math.sqrt(Y[i] * Y[i] + Y[i + 1] * Y[i + 1]))
    }
    if ($('#spectrum_flat').checked) {
        YA = YA.map((v, i) => v * freq[i]) // flatten spectrum
    }

    freq = freq.map((v: any) => 1 / v) // Flip frequency

    let rgba1 = 'rgba(' + rgba.map(v => `${v}`).join(",") + ')'
    rgba[3] = rgba[3] / 2
    let rgba2 = 'rgba(' + rgba.map(v => `${v}`).join(",") + ')'

    const data = {
        label: label,
        data: merge(freq, YA),
        fill: false,
        pointStyle: false,
        showLine: true,
        borderWidth: 2,
        cubicInterpolationMode: 'monotone',
        borderColor: rgba1,
        backgroundColor: rgba2,
    }

    return data
}


function filter_response(order: number, corners: number[], N: number, fs: number,
    Amin: number, Amax: number, rgba: number[]) {
    const options = { btype: 'bandstop', analog: false, output: 'zpk' }
    const nyq = 0.5 * fs
    let cuts1 = [corners[0] / nyq, corners[1] / nyq]
    let { z, p, k: K } = butter(order, cuts1, options)
    let { w, h } = freqz_zpk(z, p, K, { fs: fs, worN: N })
    let DC = (Amax - Amin) * 0.8
    let wh_data = w.map((_: any, i: any) => {
        return { x: 1 / w[i], y: Amin + h[i].abs() * DC }
    })

    let rgba1 = 'rgba(' + rgba.map(v => `${v}`).join(",") + ')'
    rgba[3] = rgba[3] / 2
    let rgba2 = 'rgba(' + rgba.map(v => `${v}`).join(",") + ')'

    return {
        label: "filter", data: wh_data,
        fill: false, pointStyle: false, showLine: true, borderWidth: 2, cubicInterpolationMode: 'monotone',
        borderColor: rgba1, backgroundColor: rgba2,
    }
}

async function dropHandler(ev: DragEvent) {
    ev.preventDefault()
    $('#dropdiv').classList.remove('gray')
    if (!ev.dataTransfer) {
        return
    }
    let files = [...ev.dataTransfer.items]
        .map((item) => item.getAsFile())
        .filter((file) => file);
    if (!files || files.length == 0) {
        return
    }
    const filename = files[0].name
    const txt = await files[0].text()
    let data = csv_parse(txt)
    main(data, filename)
    $('#dropdiv').style.display = 'none'
    $('#d').style.display = 'inline-block'
    $('#control').style.display = 'block'
    $('#freqplot_div').style.display = 'block'

}


function window_drop_event(e: DragEvent) {
    if (!e.dataTransfer) {
        return
    }
    if ([...e.dataTransfer.items].some((item) => item.kind === "file")) {
        e.preventDefault();
    }
}

function dragover_event(ev: DragEvent) {
    if (!ev.dataTransfer) {
        return
    }
    const files = [...ev.dataTransfer.items]
        .filter((item) => item.kind == "file")
    if (files.length > 0) {
        ev.preventDefault()
        if (files.some((item) => item.type.startsWith("text"))) {
            //console.log("set to copy")
            ev.dataTransfer.dropEffect = "copy"
            $('#dropdiv').classList.add('gray')
        } else {
            ev.dataTransfer.dropEffect = "none"
            $('#dropdiv').classList.remove('gray')
        }
    }
}

function window_dragover_event(e: DragEvent) {
    if (!e.dataTransfer) {
        return
    }
    const fileItems = [...e.dataTransfer.items]
        .filter((item) => item.kind === "file");
    if (fileItems.length > 0) {
        e.preventDefault();
        if (!$('#dropdiv').contains(e.target)) {
            e.dataTransfer.dropEffect = "none";
            $('#dropdiv').classList.remove('gray')
        }
    }
}

async function fake_drop() {
    const filename = "sample.csv"
    const res = await fetch(filename)
    const txt = await res.text()
    main(csv_parse(txt), filename)
    $('#dropdiv').style.display = 'none'
    $('#d').style.display = 'inline-block'
    $('#control').style.display = 'block'
    $('#freqplot_div').style.display = 'block'
}


export function download(data: any, filename: string, filetype: string) {
    const blob = new Blob([data], { type: filetype })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = filename
    a.click()
}

function to_csv(x: number[], y: number[], y1: number[]) {
    let lines = []
    for (let i = 0; i < x.length; i++) {
        lines.push([x[i], y[i], y1[i]].join(", "))
    }
    return lines.join("\n")
}


function download_event(_ev: Event) {

    let { x, y, k, A, dk0, filename } = data

    let width = parseFloat($('#width').value)
    let xcut0 = parseFloat($('#cut0').value)


    let sample_rate = 1 / dk0

    let order = 2
    const cutoffs = [1 / (xcut0 + width), 1 / (xcut0 - width)]
    let Af = butter_bandrej_filtfilt(A, cutoffs, sample_rate, order)

    let yout = interp(x, k, Af)


    let csv_data = `
# filename: ${filename} ${new Date().toISOString()}
# bandstop filter:
#    - center: ${xcut0}
#    - width: ${width}
#    - order: ${order}
#    - delta_k: ${dk0}
#    - sample_rate: ${sample_rate}
#   Input data was interpolated to evenly spaced, filtered, then interpolated on to original wavenumber values
# wavenumber[cm], relative_absorbance, relative_absorbance_filtered
`
    csv_data += to_csv(x, y, yout)

    let out_filename = ""
    let k1 = filename.lastIndexOf(".")
    let base = filename
    let ext = ""
    if (k1 != -1) {
        base = filename.slice(0, k1)
        ext = filename.slice(k1)
    }
    out_filename = `${base}_filter${ext}`

    download(csv_data, out_filename, "text/csv")
}

make_draggable($('#control'))
make_draggable($('#freqplot_div'))


const call_update = throttle(update, 60)

$('#cut0').addEventListener('input', (ev: Event) => {
    call_update(ev)
})
$('#width').addEventListener('input', (ev: Event) => { call_update(ev) })
$('#k0').addEventListener('input', (ev: Event) => { call_update(ev) })
$('#k1').addEventListener('input', (ev: Event) => { call_update(ev) })

$('#cut0_label').addEventListener('change', (ev: Event) => {
    let value = parseFloat((ev.target as HTMLInputElement).value)
    if (value === undefined) {
        return
    }
    ($('#cut0') as HTMLInputElement).value = value.toString()
    update(ev)
})
$('#width_label').addEventListener('change', (ev: Event) => {
    let value = parseFloat((ev.target as HTMLInputElement).value)
    if (value === undefined) {
        return
    }
    ($('#width') as HTMLInputElement).value = value.toString()
    update(ev)
})
$('#k0_label').addEventListener('change', (ev: Event) => {
    let value = parseFloat((ev.target as HTMLInputElement).value)
    if (value === undefined) {
        return
    }
    $('#k0').value = value
    update(ev)
})
$('#k1_label').addEventListener('change', (ev: Event) => {
    let value = parseFloat((ev.target as HTMLInputElement).value)
    if (value === undefined) {
        return
    }
    ($('#k1') as HTMLInputElement).value = value
    update(ev)
})

$('#xreversed').addEventListener('change', (ev: Event) => {
    chart.options.scales.x.reverse = !chart.options.scales.x.reverse
    update(ev)
})
$('#spectrum_flat').addEventListener('change', (ev: Event) => { update(ev) })

$('#new_button').addEventListener('click', (ev) => {
    chart.destroy()
    chart_freq.destroy()
    $('#dropdiv').style.display = 'flex'
    $('#d').style.display = 'none'
    $('#control').style.display = 'none'
    $('#freqplot_div').style.display = 'none'
})
$('#control_button').addEventListener('click', (ev) => {
    if ($('#control').style.display == 'none') {
        $('#control').style.display = 'block'
    } else {
        $('#control').style.display = 'none'
    }
})
$('#spectrum_button').addEventListener('click', (ev) => {
    if ($('#freqplot_div').style.display == 'none') {
        $('#freqplot_div').style.display = 'block'
    } else {
        $('#freqplot_div').style.display = 'none'
    }
})
$('#dropdiv').addEventListener("drop", dropHandler)
$('#dropdiv').addEventListener("dragover", dragover_event)
window.addEventListener("dragover", window_dragover_event)
window.addEventListener("drop", window_drop_event)
$('#download').addEventListener('click', download_event)
$('#sample').addEventListener('click', (ev) => {
    ev.stopPropagation()
    ev.preventDefault()
    fake_drop()
})

function update_fringe(ev: Event) {
    const t_el = $('#thickness') as HTMLInputElement
    const f_el = $('#fringing') as HTMLInputElement
    const ri_el = $('#refractive_index') as HTMLInputElement
    let t = parseFloat(t_el.value)
    let f = parseFloat(f_el.value)
    let ri = parseFloat(ri_el.value)
    if (ev === null) {
        t_el.value = ((1 / (2 * f * ri))).toFixed(6)
    } else if (ev.target == t_el) {
        f_el.value = (1 / (2 * t * ri)).toFixed(6)
    } else if (ev.target == f_el) {
        t_el.value = ((1 / (2 * f * ri))).toFixed(6)
    } else if (ev.target == ri_el) {
        f_el.value = (1 / (2 * t * ri)).toFixed(6)
    }
}
$('#thickness').addEventListener('change', (ev) => { update_fringe(ev) })
$('#refractive_index').addEventListener('change', (ev) => { update_fringe(ev) })
$('#fringing').addEventListener('change', (ev) => { update_fringe(ev) })

update_fringe(null)

//fake_drop()
