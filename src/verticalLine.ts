


export const verticalLinePlugin = {
    id: 'verticalLinePlugin',
    renderVerticalLine: function(chart: any, options: any, label: string, value: number) {
        let x0 = chart.scales.x.getPixelForValue(value)
        const scale = chart.scales.y
        const ctx = chart.ctx;

        // render vertical line
        ctx.beginPath();
        ctx.lineWidth = options.width;
        ctx.strokeStyle = options.color
        ctx.moveTo(x0, scale.top);
        ctx.lineTo(x0, scale.bottom);
        ctx.stroke();

        // write label
        ctx.fillStyle = options.color
        ctx.save()
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom'
        ctx.translate(x0, (scale.bottom - scale.top) * 0.1 + scale.top);
        ctx.rotate(-Math.PI / 2)
        ctx.fillText(label, 0, 0)
        ctx.restore()
    },
    beforeDraw: function(chart: any, _args: any, options: any) {
        //console.log('afterUpdate', chart.options.plugins.verticalLinePlugin.lineAtIndex)
        const lines = chart.options.plugins.verticalLinePlugin.lines
        if (lines) {
            lines.forEach((v: any) => this.renderVerticalLine(chart, options, v[0], v[1]));
        }
    },
    defaults: {
        lines: [],
        color: "black",
        width: 1,
    }
};

//Chart.plugins.register(verticalLinePlugin);
