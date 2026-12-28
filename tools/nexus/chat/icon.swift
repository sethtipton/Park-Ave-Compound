import AppKit
let dest = URL(fileURLWithPath:CommandLine.arguments[1])
for size in [16,32,128,256,512] {
    for scale in [1,2] {
        let n = size*scale
        let rep = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:rep)
        let ctx = NSGraphicsContext.current!.cgContext
        ctx.scaleBy(x:CGFloat(n)/1024,y:CGFloat(n)/1024)
        let base = NSBezierPath(roundedRect:NSRect(x:92,y:92,width:840,height:840),xRadius:195,yRadius:195)
        NSGradient(starting:NSColor(calibratedRed:0.04,green:0.12,blue:0.19,alpha:1),ending:NSColor(calibratedRed:0.12,green:0.45,blue:0.45,alpha:1))!.draw(in:base,angle:70)
        let mint = NSColor(calibratedRed:0.57,green:0.96,blue:0.86,alpha:1)
        mint.setStroke()
        let roof = NSBezierPath()
        roof.lineWidth=43
        roof.lineCapStyle = .round
        roof.lineJoinStyle = .round
        roof.move(to:NSPoint(x:215,y:505))
        for (x,y) in [(512,779),(809,505),(749,505),(749,287),(275,287),(275,505),(215,505)]{
            roof.line(to:NSPoint(x:x,y:y))
        }
        roof.stroke()
        let star=NSBezierPath()
        star.move(to:NSPoint(x:512,y:661))
        star.curve(to:NSPoint(x:674,y:500),controlPoint1:NSPoint(x:535,y:545),controlPoint2:NSPoint(x:557,y:523))
        star.curve(to:NSPoint(x:512,y:339),controlPoint1:NSPoint(x:557,y:477),controlPoint2:NSPoint(x:535,y:455))
        star.curve(to:NSPoint(x:350,y:500),controlPoint1:NSPoint(x:489,y:455),controlPoint2:NSPoint(x:467,y:477))
        star.curve(to:NSPoint(x:512,y:661),controlPoint1:NSPoint(x:467,y:523),controlPoint2:NSPoint(x:489,y:545))
        NSColor.white.setFill()
        star.fill()
        let suffix=scale==2 ? "@2x" : ""
        try rep.representation(using:.png,properties:[:])!.write(to:dest.appendingPathComponent("icon_\(size)x\(size)\(suffix).png"))
    }
}
