let active_div: any = null
let action = 0

let None = 0
let Move = 1
let Left = 2
let Right = 4
let Top = 8
let Bottom = 16

let Tolerance = 5

function make_window_buttons(parent: HTMLElement) {
    const buttons: any = { 'button-red': 'close' }// 'button-yellow': 'minimize', 'button-green': 'resize'}
    let box = document.createElement('div')
    for (const b of Object.keys(buttons)) {
        const button = document.createElement('div')
        button.classList.add(b)
        button.classList.add('window-button')
        button.title = buttons[b]
        button.addEventListener('click', (_ev) => {
            switch (buttons[b]) {
                case "close": parent.style.display = 'none'; break;
                //case "minimize": ev.target.parent.(); break;
            }
        })
        box.appendChild(button)
    }
    box.classList.add('window-button-box')
    return box
}

export function make_draggable(el: HTMLElement) {
    //console.log(el, el.id)
    if (!el.id) {
        el.id = el.tagName
    }
    el.style.margin = "0";
    const rect = el.getBoundingClientRect()
    el.dataset.width = rect.width + "px"
    el.dataset.height = rect.height + "px"
    //let key_pos = `${el.id}-pos`
    //let pos = null
    //const div = document.createElement('div')

    el.appendChild(make_window_buttons(el))

    el.addEventListener('mouseover', (ev) => {
        // console.log('mouseover')
        const rect = el.getBoundingClientRect()
        let left = el.offsetLeft - ev.clientX
        let top = el.offsetTop - ev.clientY
        let bottom = (el.offsetTop + rect.height) - ev.clientY
        let right = (el.offsetLeft + rect.width) - ev.clientX
        if ([left, top, bottom, right].every(v => Math.abs(v) > Tolerance)) {
            el.style.cursor = "auto"
            return
        }
        let z = 0
        z |= (Math.abs(left) <= Tolerance) ? Left : 0
        z |= (Math.abs(right) <= Tolerance) ? Right : 0
        z |= (Math.abs(top) <= Tolerance) ? Top : 0
        z |= (Math.abs(bottom) <= Tolerance) ? Bottom : 0;

        switch (z) {
            case Left:
            case Right:
                el.style.cursor = "ew-resize"
                break
            case Top:
            case Bottom:
                el.style.cursor = "ns-resize"
                break
            case Top | Left:
            case Bottom | Right:
                el.style.cursor = "nwse-resize"
                break
            case Top | Right:
            case Bottom | Left:
                el.style.cursor = "nesw-resize"
                break
            default:
                el.style.cursor = "auto"
        }
    })
    el.addEventListener('mouseout', (_ev) => {
        el.style.cursor = 'auto'
    })

    el.addEventListener('mousedown', (ev) => {
        // console.log('mousedown', ev.target.tagName)
        let target = ev.target as HTMLElement
        if (target.tagName.toLowerCase() == 'input') {
            return
        }
        if (target.tagName.toLowerCase() == 'canvas') {
            return
        }
        if (active_div && active_div != el.id) {
            active_div = null
            action = None
            return
        }
        const rect = el.getBoundingClientRect()
        if (!el.dataset.width || !el.dataset.height ||
            parseInt(el.dataset.width) == 0 || parseInt(el.dataset.height) == 0) {
            //const rect = el.getBoundingClientRect()
            el.dataset.width = rect.width + "px"
            el.dataset.height = rect.height + "px"
            el.style.width = rect.width + 'px'
            el.style.height = rect.height + 'px'
        }
        let left = el.offsetLeft - ev.clientX
        let top = el.offsetTop - ev.clientY
        let bottom = (el.offsetTop + rect.height) - ev.clientY
        let right = (el.offsetLeft + rect.width) - ev.clientX
        action = None
        if (Math.abs(left) > Tolerance && Math.abs(top) > Tolerance &&
            Math.abs(right) > Tolerance && Math.abs(bottom) > Tolerance) {
            action = Move
        } else {
            if (Math.abs(left) <= Tolerance) {
                action = action | Left
            }
            if (Math.abs(right) <= Tolerance) {
                action = action | Right
            }
            if (Math.abs(top) <= Tolerance) {
                action = action | Top
            }
            if (Math.abs(bottom) <= Tolerance) {
                action = action | Bottom
            }
        }
        //console.log(action, left, right, top, bottom)

        el.dataset.x = ev.clientX + ""
        el.dataset.y = ev.clientY + ""
        ev.stopPropagation()
        ev.preventDefault()
        //ev.stopImmediatePropagation()
        active_div = el.id
    })
}
window.addEventListener('mouseup', (ev) => {
    // console.log('mouse up')
    if (!active_div) {
        return
    }
    const el = document.querySelector(`#${active_div}`) as HTMLElement
    const currentTarget = ev.currentTarget as HTMLElement
    if (active_div != currentTarget.id) {
        active_div = null
        action = None
        return
    }

    // console.log("mouseup", el.id, document.querySelector('#cut0').value)
    delete el.dataset.x
    delete el.dataset.y
    ev.stopPropagation()
    ev.preventDefault()
    ev.stopImmediatePropagation()
    active_div = null
    action = None
    //console.log("mouseup", el.id, document.querySelector('#cut0').value)
})

window.addEventListener('mousemove', (ev) => {
    // console.log('mousemove', active_div)
    if (!active_div) {
        return
    }
    //if(active_div && active_div != ev.currentTarget.id) {
    //    active_div = null
    //    return
    //}

    const el = document.querySelector(`#${active_div}`) as HTMLElement
    //console.log("mousemove", active_div)
    if (el && el.dataset.x !== undefined && el.dataset.y != undefined) {
        const rect = el.getBoundingClientRect()

        let dx = parseInt(el.dataset.x) - ev.clientX
        let dy = parseInt(el.dataset.y) - ev.clientY

        let x = Math.max(5, el.offsetLeft - dx)
        let y = Math.max(5, el.offsetTop - dy)
        x = Math.min(x, document.body.offsetWidth - el.offsetWidth - 5)
        y = Math.min(y, document.body.offsetHeight - el.offsetHeight - 5)

        if (action == Move) {
            el.style.left = x + "px"
            el.style.top = y + "px"
        }
        if (action & Left) {
            el.style.left = x + "px"
            el.style.width = (rect.width + dx) + "px"
        }
        if (action & Top) {
            el.style.top = y + "px"
            el.style.height = (rect.height + dy) + "px"
        }
        if (action & Right) {
            if (el.offsetLeft + rect.width - dx > document.body.offsetWidth - 5) {
                dx = 0
            }
            if (rect.width - dx < 100) {
                dx = 0
            }
            el.style.width = (rect.width - dx) + "px"
        }
        if (action & Bottom) {
            if (el.offsetTop + rect.height - dy > document.body.offsetHeight - 5) {
                dy = 0
            }
            if (rect.height - dy < 100) {
                dy = 0
            }
            el.style.height = (rect.height - dy) + "px"
        }


        el.dataset.x = ev.clientX + ""
        el.dataset.y = ev.clientY + ""

        ev.stopPropagation()
        ev.preventDefault()
        //store.set(key_pos, {x, y})
    }
})
