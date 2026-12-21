"use client"

import { useEffect, useRef, useState } from "react"
import ToolBar from "./ToolBar";
import { type IDrawShapes } from "../../types/DrawShapes";
import useToolBar from "../../hooks/useToolBar";
import { clientMessageSchema } from "@repo/validation";
import { toast } from "sonner";
import InfoMsg from "../canvas-page/InfoMsg";
import ChatMsg from "../canvas-page/ChatMsg";
import { Pointer } from "lucide-react";


interface IClientCanvasProps {
    useLocalStorage?: boolean;
    roomName: string;
    userName?: string;
}


export interface IAllMsg {
    type: "chat";
    payload: {
        msg: string;
        fromUser: string;
    }
}

export interface IAllWsDrawing {
    type: "canvas_drawing",
    payload: {
        msg: string;
        fromUser: string;
    }
}

export interface IMouseTrack {
    username: string;
    msg: {
        x: number;
        y: number;
    }
}

export interface ITyping {
    fromUser: string;
}

export type IWebsocketConnectionType = "error" | "pending" | "successful"

export default function ClientCanvas({ useLocalStorage = true, roomName = "free", userName = "guest" }: IClientCanvasProps) {

    const myCanvas = useRef<HTMLCanvasElement>(null);
    const initialPoint = useRef({ x: 0, y: 0 });
    const previousPoint = useRef({ x: 0, y: 0 });
    const currentPencilIndex = useRef<number>(null);
    const widthHeight = useRef({ x: 0, y: 0 });
    const isStart = useRef(false);
    const allData = useRef<IDrawShapes[]>([]);
    const [settingWebsocket, setSettingWebsocket] = useState(false);
    const wsRef = useRef<WebSocket | null>(null);
    const [allMsg, setAllMsg] = useState<IAllMsg[]>([]);
    const [mouseTrack, setMouseTrack] = useState<IMouseTrack[] | []>([]);
    const [showTyping, setShowTyping] = useState<ITyping | null>(null);
    const timerRef = useRef<NodeJS.Timeout>(null);
    const [activeUserCount, setActiveUserCount] = useState<number | null>(null);
    const eraserCursorRef = useRef<HTMLDivElement>(null);
    const [websocketConnectionType, setWebsocketConnectionType] = useState<IWebsocketConnectionType>("pending");


    const myToolBar = useToolBar();
    const selectedTool = useRef(myToolBar.selectedItem);


    function sendDrawingToSocket(value: IDrawShapes) {
        // console.log("what shape it is : ", value);
        wsRef.current?.send(JSON.stringify({
            type: "canvas_drawing",
            payload: {
                msg: value
            }
        }));
    }


    function drawingShapes(ctx: CanvasRenderingContext2D | null, canvas: HTMLCanvasElement | null) {
        if (!ctx) return;
        if (!canvas) return;
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 2;

        // ctx.clearRect(0, 0, canvas.width, canvas.height);

        allData.current.forEach(item => {
            const { shape } = item;


            if (shape === "square") {
                ctx.strokeRect(item.x, item.y, item.w, item.h);
            }

            if (shape === "circle") {
                const { x, y, w, h, rotationAngle, startAngle, endAngle } = item;
                ctx.beginPath();
                ctx.ellipse(x, y, w, h, rotationAngle, startAngle, endAngle);
                ctx.stroke();
            }

            if (shape === "line") {
                const { x, y, w, h } = item;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(w, h);
                ctx.stroke();
            }

            if (shape === "triangle") {
                const { x, y, w, h } = item;

                const topX = x + w / 2;
                const topY = y;

                const bottomLeftX = x;
                const bottomLeftY = y + h;

                const bottomRightX = x + w;
                const bottomRightY = y + h;

                ctx.beginPath();

                ctx.moveTo(topX, topY);
                ctx.lineTo(bottomRightX, bottomRightY);
                ctx.lineTo(bottomLeftX, bottomLeftY);
                ctx.closePath();
                ctx.stroke();

            }

            if (shape === "pencil") {
                const { points } = item;
                if (!points) return;
                if (points.length < 2) return;

                ctx.beginPath();

                const firstPoint = points[0];
                if (!firstPoint) return;

                ctx.moveTo(firstPoint.x, firstPoint.y);

                for (let i = 1; i < points.length; i++) {
                    const point = points[i];
                    if (!point) continue;

                    ctx.lineTo(
                        point.x,
                        point.y
                    );
                }

                // ctx.strokeStyle = "black";
                // ctx.lineWidth = 2;
                ctx.lineCap = "round";

                ctx.stroke();
            }

            if (shape === "right-arrow") {
                const { x: startX, y: startY, w: endX, h: endY } = item;
                const headLength = 12;

                const angle = Math.atan2(
                    endY - startY,
                    endX - startX
                );

                ctx.beginPath();

                // Main line
                ctx.moveTo(startX, startY);
                ctx.lineTo(endX, endY);

                // Arrow head
                ctx.moveTo(endX, endY);
                ctx.lineTo(
                    endX - headLength * Math.cos(angle - Math.PI / 6),
                    endY - headLength * Math.sin(angle - Math.PI / 6)
                );

                ctx.moveTo(endX, endY);
                ctx.lineTo(
                    endX - headLength * Math.cos(angle + Math.PI / 6),
                    endY - headLength * Math.sin(angle + Math.PI / 6)
                );

                ctx.stroke();

            }

            if (shape === "diamond") {
                const { x: startX, y: startY, w: endX, h: endY } = item;

                // const endX = e.clientX - value.left;
                // const endY = e.clientY - value.top;

                // const startX = initialPoint.current.x;
                // const startY = initialPoint.current.y;

                const width = endX - startX;
                const height = endY - startY;

                // Four points of the diamond
                const topX = startX + width / 2;
                const topY = startY;

                const rightX = startX + width;
                const rightY = startY + height / 2;

                const bottomX = startX + width / 2;
                const bottomY = startY + height;

                const leftX = startX;
                const leftY = startY + height / 2;

                ctx.beginPath();

                ctx.moveTo(topX, topY);
                ctx.lineTo(rightX, rightY);
                ctx.lineTo(bottomX, bottomY);
                ctx.lineTo(leftX, leftY);
                ctx.closePath();

                ctx.stroke();
            }


            if (shape === "eraser") {
                const { points } = item;

                if (!points || points.length < 2) return;

                ctx.save();

                ctx.globalCompositeOperation = "destination-out";
                ctx.lineWidth = 20;
                ctx.lineCap = "round";
                ctx.lineJoin = "round";

                ctx.beginPath();

                const firstPoint = points[0];

                if (!firstPoint) {
                    ctx.restore();
                    return;
                }

                ctx.moveTo(firstPoint.x, firstPoint.y);

                for (let i = 1; i < points.length; i++) {
                    const point = points[i];

                    if (!point) continue;

                    ctx.lineTo(point.x, point.y);
                }

                ctx.stroke();

                ctx.restore();
            }


        })

    }

    useEffect(() => {
        const cursor = eraserCursorRef.current;
        if (!cursor) return;

        cursor.style.display =
            myToolBar.selectedItem === "eraser" ? "block" : "none";
    }, [myToolBar.selectedItem]);

    useEffect(() => {
        selectedTool.current = myToolBar.selectedItem;
    }, [myToolBar.selectedItem]);


    useEffect(() => {
        const canvas = myCanvas.current;
        if (!canvas) return;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        if (useLocalStorage) {
            const data = localStorage.getItem("canvas_data");
            if (data) {
                try {
                    allData.current = JSON.parse(data);
                } catch {
                    allData.current = [];
                }
            } else {
                localStorage.setItem("canvas_data", JSON.stringify(allData.current));
            }
        }

        function handleMouseDown(e: MouseEvent) {
            if (!canvas) return;

            const rect = canvas.getBoundingClientRect();

            isStart.current = true;

            const startX = e.clientX - rect.left;
            const startY = e.clientY - rect.top;

            initialPoint.current = {
                x: startX,
                y: startY,
            };
            widthHeight.current = { x: 0, y: 0 };
            previousPoint.current = { x: startX, y: startY };


            if (selectedTool.current === "pencil") {
                allData.current.push({ shape: "pencil", points: [{ x: startX, y: startY }] });
                currentPencilIndex.current = allData.current.length - 1;
            }
            if (selectedTool.current === "eraser") {
                allData.current.push({
                    shape: "eraser",
                    points: [{ x: startX, y: startY }]
                });

                currentPencilIndex.current = allData.current.length - 1;
            }
        }

        function handleMouseMove(e: MouseEvent) {
            if (!canvas) return;
            if (!ctx) return;
            const value = canvas.getBoundingClientRect();

            if (selectedTool.current === "eraser") {
                const cursor = eraserCursorRef.current;

                if (cursor) {
                    cursor.style.display = "block";
                    cursor.style.left = `${e.clientX}px`;
                    cursor.style.top = `${e.clientY}px`;
                }
            }

            wsRef.current?.send(JSON.stringify({
                type: "mouse_movement",
                payload: {
                    msg: { x: e.clientX, y: e.clientY }
                }
            }))

            if (!isStart.current) return;

            ctx.clearRect(0, 0, canvas.width, canvas.height);
            drawingShapes(ctx, canvas);

            if (selectedTool.current === "arrow") {
                const x = e.clientX - value.left;
                const y = e.clientY - value.top;

                const width = x - initialPoint.current.x;
                const height = y - initialPoint.current.y;

                // ctx.shadowColor = "#dd5533";
                // ctx.shadowBlur = 5;
                // ctx.lineJoin = "bevel";
                ctx.fillStyle = "rgba(0, 255, 0, 0.1)"
                ctx.fillRect(initialPoint.current.x, initialPoint.current.y, width, height);
                // ctx.strokeStyle = "green";
                // ctx.strokeRect(
                //     initialPoint.current.x,
                //     initialPoint.current.y,
                //     width,
                //     height
                // );

            }

            if (selectedTool.current === "square") {
                const x = e.clientX - value.left;
                const y = e.clientY - value.top;

                const width = x - initialPoint.current.x;
                const height = y - initialPoint.current.y;

                // ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
                ctx.strokeStyle = "black"
                ctx.strokeRect(initialPoint.current.x, initialPoint.current.y, width, height);
            }

            if (selectedTool.current === "circle") {
                const x = e.clientX - value.left;
                const y = e.clientY - value.top;

                const width = x - initialPoint.current.x;
                const height = y - initialPoint.current.y;

                const centerX = initialPoint.current.x + width / 2;
                const centerY = initialPoint.current.y + height / 2;

                const radiusX = Math.abs(width / 2);
                const radiusY = Math.abs(height / 2);

                ctx.beginPath();

                ctx.ellipse(
                    centerX,
                    centerY,
                    radiusX,
                    radiusY,
                    0,
                    0,
                    Math.PI * 2
                );

                ctx.stroke();
            }

            if (selectedTool.current === "line") {

                const x = initialPoint.current.x;
                const y = initialPoint.current.y;

                const width = e.clientX - value.left;
                const height = e.clientY - value.top;

                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(width, height);
                ctx.stroke();
            }

            if (selectedTool.current === "triangle") {
                const x = e.clientX - value.left;
                const y = e.clientY - value.top;

                const width = x - initialPoint.current.x;
                const height = y - initialPoint.current.y;

                const startX = initialPoint.current.x;
                const startY = initialPoint.current.y;

                // Three points
                const topX = startX + width / 2;
                const topY = startY;

                const bottomLeftX = startX;
                const bottomLeftY = startY + height;

                const bottomRightX = startX + width;
                const bottomRightY = startY + height;

                ctx.beginPath();

                ctx.moveTo(topX, topY);
                ctx.lineTo(bottomRightX, bottomRightY);
                ctx.lineTo(bottomLeftX, bottomLeftY);
                ctx.closePath();
                ctx.stroke();
            }

            if (selectedTool.current === "pencil") {
                const x = e.clientX - value.left;
                const y = e.clientY - value.top;

                ctx.beginPath();

                ctx.moveTo(
                    previousPoint.current.x,
                    previousPoint.current.y
                );

                ctx.lineTo(x, y);

                ctx.strokeStyle = "black";
                // ctx.lineWidth = 2;
                ctx.lineCap = "round";

                ctx.stroke();

                const index = currentPencilIndex.current;

                if (index !== null) {
                    const pencil = allData.current[index];

                    if (pencil?.shape === "pencil") {
                        pencil.points.push({ x, y });
                    }
                }


                // Current point becomes the previous point
                previousPoint.current = {
                    x,
                    y,
                };
                return;
            }

            if (selectedTool.current === "eraser") {
                const x = e.clientX - value.left;
                const y = e.clientY - value.top;

                const index = currentPencilIndex.current;

                if (index !== null) {
                    const eraser = allData.current[index];

                    if (eraser?.shape === "eraser") {
                        eraser.points.push({ x, y });
                    }
                }

                ctx.clearRect(0, 0, canvas.width, canvas.height);
                drawingShapes(ctx, canvas);

                return;
            }

            if (selectedTool.current === "right-arrow") {
                const endX = e.clientX - value.left;
                const endY = e.clientY - value.top;

                const startX = initialPoint.current.x;
                const startY = initialPoint.current.y;

                const headLength = 12;

                const angle = Math.atan2(
                    endY - startY,
                    endX - startX
                );

                ctx.beginPath();

                // Main line
                ctx.moveTo(startX, startY);
                ctx.lineTo(endX, endY);

                // Left side of arrow head
                ctx.moveTo(endX, endY);
                ctx.lineTo(
                    endX - headLength * Math.cos(angle - Math.PI / 6),
                    endY - headLength * Math.sin(angle - Math.PI / 6)
                );

                // Right side of arrow head
                ctx.moveTo(endX, endY);
                ctx.lineTo(
                    endX - headLength * Math.cos(angle + Math.PI / 6),
                    endY - headLength * Math.sin(angle + Math.PI / 6)
                );

                ctx.stroke();
                return;
            }

            if (selectedTool.current === "diamond") {
                const endX = e.clientX - value.left;
                const endY = e.clientY - value.top;

                const startX = initialPoint.current.x;
                const startY = initialPoint.current.y;

                const width = endX - startX;
                const height = endY - startY;

                // Four points of the diamond
                const topX = startX + width / 2;
                const topY = startY;

                const rightX = startX + width;
                const rightY = startY + height / 2;

                const bottomX = startX + width / 2;
                const bottomY = startY + height;

                const leftX = startX;
                const leftY = startY + height / 2;

                ctx.beginPath();

                ctx.moveTo(topX, topY);
                ctx.lineTo(rightX, rightY);
                ctx.lineTo(bottomX, bottomY);
                ctx.lineTo(leftX, leftY);
                ctx.closePath();

                // Outline only
                ctx.stroke();
                return;
            }


        }

        function handleMouseUp(e: MouseEvent) {
            if (!canvas) return;
            const value = canvas.getBoundingClientRect();

            isStart.current = false;

            const x = e.clientX - value.left;
            const y = e.clientY - value.top;

            if (selectedTool.current === "square") {
                const width = x - initialPoint.current.x;
                const height = y - initialPoint.current.y;

                const finalShape: IDrawShapes = {
                    shape: "square",
                    x: initialPoint.current.x,
                    y: initialPoint.current.y,
                    w: width,
                    h: height,
                };

                sendDrawingToSocket(finalShape);
                allData.current.push(finalShape);

            }

            if (selectedTool.current === "circle") {
                if (!ctx) return;

                const width = x - initialPoint.current.x;
                const height = y - initialPoint.current.y;

                const centerX = initialPoint.current.x + width / 2;
                const centerY = initialPoint.current.y + height / 2;

                const radiusX = Math.abs(width / 2);
                const radiusY = Math.abs(height / 2);

                const finalShape: IDrawShapes = {
                    shape: "circle",
                    x: centerX,
                    y: centerY,
                    w: radiusX,
                    h: radiusY,
                    rotationAngle: 0,
                    startAngle: 0,
                    endAngle: Math.PI * 2
                }
                sendDrawingToSocket(finalShape);
                allData.current.push(finalShape);

            }

            if (selectedTool.current === "line") {

                const finalShape: IDrawShapes = {
                    shape: "line",
                    x: initialPoint.current.x,
                    y: initialPoint.current.y,
                    w: x,
                    h: y
                }
                sendDrawingToSocket(finalShape);
                allData.current.push(finalShape);

            }

            if (selectedTool.current === "triangle") {

                const width = x - initialPoint.current.x;
                const height = y - initialPoint.current.y;

                const startX = initialPoint.current.x;
                const startY = initialPoint.current.y;

                const finalShape: IDrawShapes = {
                    shape: "triangle",
                    x: startX,
                    y: startY,
                    w: width,
                    h: height
                }
                sendDrawingToSocket(finalShape);
                allData.current.push(finalShape);
            }

            if (selectedTool.current === "pencil") {
                const index = currentPencilIndex.current;

                if (index !== null) {
                    const pencil = allData.current[index];

                    if (
                        pencil?.shape === "pencil" &&
                        pencil.points.length > 1
                    ) {
                        sendDrawingToSocket(pencil);
                    }
                }

                currentPencilIndex.current = null;
            }

            if (selectedTool.current === "eraser") {
                const index = currentPencilIndex.current;

                if (index !== null) {
                    const eraser = allData.current[index];

                    if (eraser?.shape === "eraser") {
                        sendDrawingToSocket(eraser);
                    }
                }

                currentPencilIndex.current = null;
            }

            if (selectedTool.current === "right-arrow") {
                const finalShape: IDrawShapes = {
                    shape: "right-arrow",
                    x: initialPoint.current.x,
                    y: initialPoint.current.y,
                    w: x,
                    h: y
                };
                sendDrawingToSocket(finalShape);
                allData.current.push(finalShape);
            }

            if (selectedTool.current === "diamond") {
                const finalShape: IDrawShapes = {
                    shape: "diamond",
                    x: initialPoint.current.x,
                    y: initialPoint.current.y,
                    w: x,
                    h: y
                };
                sendDrawingToSocket(finalShape);
                allData.current.push(finalShape);
            }

            if (useLocalStorage) {
                localStorage.setItem("canvas_data", JSON.stringify(allData.current));
            }
            drawingShapes(ctx, canvas);
        }

        function resizeCanvas() {
            if (!canvas) return;

            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            drawingShapes(ctx, canvas);
        }

        resizeCanvas();

        canvas.addEventListener("mousedown", handleMouseDown);
        canvas.addEventListener("mouseup", handleMouseUp);
        canvas.addEventListener("mousemove", handleMouseMove);
        window.addEventListener("resize", resizeCanvas);

        return () => {
            canvas.removeEventListener("mousedown", handleMouseDown);
            canvas.removeEventListener("mouseup", handleMouseUp);
            canvas.removeEventListener("mousemove", handleMouseMove);
            window.removeEventListener("resize", resizeCanvas);
        };
    }, []);


    // websocket connection related useEffect.

    useEffect(() => {
        if (useLocalStorage) return;

        setSettingWebsocket(true);
        const ws = new WebSocket(`${process.env.NEXT_PUBLIC_WEBSOCKET_URL}`);
        wsRef.current = ws;

        ws.onmessage = (event) => {
            const parsedMsg = JSON.parse(event.data);

            if (parsedMsg.msg === "ready") {
                ws.send(JSON.stringify({
                    type: "join_room",
                    payload: {
                        slug: roomName
                    }
                }));
            }

            if (parsedMsg.type === "joined_room") {
                toast.success(parsedMsg.payload.msg);
                setSettingWebsocket(false);
                return;
            }

            if (parsedMsg.type === "chat") {
                setAllMsg(prev => ([...prev, parsedMsg]));
                return;
            }

            if (parsedMsg.type === "canvas_drawing") {
                const drawing = parsedMsg.payload.msg;

                const canvas = myCanvas.current;
                if (!canvas) return;

                const ctx = canvas.getContext("2d");
                if (!ctx) return;

                allData.current.push(drawing);
                drawingShapes(ctx, canvas);
                return;
            }

            if (parsedMsg.type === "mouse_movement") {
                const username = parsedMsg.payload.fromUser;
                const msg = parsedMsg.payload.msg;

                setMouseTrack(prev => {

                    const userExist = prev.find(user => user.username === username);

                    if (userExist) {
                        return prev.map(item => {
                            if (item.username === username) {
                                return { username: item.username, msg }
                            } else {
                                return item;
                            }
                        })
                    } else {
                        return [...prev, { username, msg }]
                    }
                })
                return;
            }

            if (parsedMsg.type === "user_typing") {
                const userName = parsedMsg.payload.fromUser;
                setShowTyping({ fromUser: userName });

                if (timerRef.current) {
                    clearTimeout(timerRef.current);
                }

                timerRef.current = setTimeout(() => {
                    setShowTyping(null);
                }, 1000);

                return;
            }

            if (parsedMsg.type === "leave_room") {
                const msg = parsedMsg.payload.msg;
                toast.message(`${msg}`);
                return;
            }

            if (parsedMsg.type === "online_user_count") {
                const count = parsedMsg.payload.count;
                setActiveUserCount(count);
                return;
            }

            if (parsedMsg.type === "error") {
                console.log("error message: ", event);
            }
        }

        ws.onerror = (event) => {
            setWebsocketConnectionType("error");
        }


        return () => {
            ws.close();
            wsRef.current = null;
        };

    }, []);




    return (
        <>

            {
                !useLocalStorage && <ChatMsg
                    userName={userName}
                    wsRef={wsRef}
                    allMsg={allMsg}
                    setAllMsg={setAllMsg}
                    showTyping={showTyping}
                    activeUserCount={activeUserCount}
                />
            }

            <div
                ref={eraserCursorRef}
                className="fixed z-[100] pointer-events-none rounded-full border-2 border-black"
                style={{
                    left: 0,
                    top: 0,
                    width: 20,
                    height: 20,
                    transform: "translate(-50%, -50%)",
                    display: "none",
                }}
            />


            <div className="relative">
                <ToolBar />
                <canvas
                    ref={myCanvas}
                    height={600}
                    width={1300}
                    className={`bg-white ${myToolBar.selectedItem === "eraser" ? "cursor-none" : ""}`}
                />



                {
                    mouseTrack.map(user => (
                        <div
                            key={user.username}
                            className="fixed flex flex-col pointer-events-none z-50"
                            style={{
                                left: user.msg.x,
                                top: user.msg.y
                            }}
                        >
                            <Pointer className="text-black" />

                            <span className="absolute left-4 top-full bg-black text-white px-2 py-1 rounded">
                                {user.username}
                            </span>

                        </div>
                    ))
                }
            </div>

            {
                settingWebsocket && <InfoMsg websocketConnectionType={websocketConnectionType} />
            }
        </>
    )
}