import WebSocket, { WebSocketServer } from "ws";
import authChecker from "./authChecker.js";
import  { clientMessageSchema } from "@repo/validation";
import type { IUserInfo } from "./types/allTypes.js";
import { prisma } from "@repo/db";
import { onlineUserBroadCast } from "./handlers/onlineUserBroadcast.js";


export const allSockets = new Map<string , Set<WebSocket>>();
export const socketMapping = new Map<WebSocket, IUserInfo>();

const wss = new WebSocketServer({port : 8080});

wss.on("connection", async(socket, request)=>{
    const session = await authChecker(request);

    if(!session){
        socket.close(1008, "authentication failed");
        return ;
    }

    socket.send(JSON.stringify({
        msg : "ready"
    }));

    socket.on("message", async(data)=>{
        try {

            const msg = JSON.parse(data.toString());
            const result = clientMessageSchema.safeParse(msg);

            if(!result.success){
                const err = result.error.issues[0]?.message;
                throw new Error(`invalid client msg schema: err: ${err}`);
            }

            const {id, name} = session.user;

            if(result.data.type === "join_room"){
                const slug = result.data.payload.slug;

                if(!allSockets.has(slug)){
                    allSockets.set(slug, new Set());
                }

                allSockets.get(slug)?.add(socket);
                socketMapping.set(socket, {name, userId: id, slug});

                 allSockets.get(slug)?.forEach(s => {
                    if(s.readyState === s.OPEN){
                        s.send(JSON.stringify({
                            type : "joined_room",
                            payload : {
                                msg : `${name} joined the room successfully`
                            }
                        }))
                    }
                })

                onlineUserBroadCast(slug);
                return;

            }

            if(result.data.type === "chat"){
                const msg = result.data.payload.msg;
                const name = socketMapping.get(socket)?.name;
                const slug = socketMapping.get(socket)?.slug;

                if(!slug || !name){
                    throw new Error("user not joined any room");
                }

                return allSockets.get(slug)?.forEach(s => {
                    if(s !== socket){
                        s.send(JSON.stringify({
                            type : "chat",
                            payload : {
                                msg : msg,
                                fromUser : name
                            }
                        }))
                    }
                })


            }

            if(result.data.type === "user_typing"){
                const name = socketMapping.get(socket)?.name;
                const slug = socketMapping.get(socket)?.slug;

                if(!slug || !name){
                    throw new Error("user not joined any room");
                }

                return allSockets.get(slug)?.forEach(s => {
                     if(s !== socket){
                        s.send(JSON.stringify({
                            type : "user_typing",
                            payload : {
                                fromUser: name
                            }
                        }))
                     }
                })

            }


            if(result.data.type === "canvas_drawing"){
                const drawing = result.data.payload.msg;
                const name = socketMapping.get(socket)?.name;
                const slug = socketMapping.get(socket)?.slug;

                if(!slug || !name){
                    throw new Error("user not joined any room");
                }

                // console.log("value getting in canvas_drawing type: ", result.data);

                return allSockets.get(slug)?.forEach((s) => {
                    if(s !== socket){
                         s.send(JSON.stringify({
                            type : "canvas_drawing",
                            payload : {
                                msg : drawing,
                            }
                         }))
                    }
                })
                
            }

            if(result.data.type === "mouse_movement"){
                const msg = result.data.payload.msg;
                const name = socketMapping.get(socket)?.name;
                const slug = socketMapping.get(socket)?.slug;

                if(!name || !slug){
                    throw new Error("user not joined any room");
                }

                return allSockets.get(slug)?.forEach(s => {
                     if(s !== socket){
                          s.send(JSON.stringify({
                            type : "mouse_movement",
                                payload : {
                                    msg,
                                    fromUser: name
                                }
                          }))
                     }
                })

            }


            if(result.data.type === "leave_room"){

                const userInfo = socketMapping.get(socket);

                if(!userInfo || !userInfo.name || !userInfo.slug){
                    throw new Error("user not joined any room");
                }

                // const roomExist = await prisma.room.findUnique({
                //     where : {slug : userInfo.slug}
                // })

                // if(!roomExist){
                //     throw new Error("invalid room name");
                // }

                // const leaveRoom = await prisma.roomMember.delete({
                //     where: {
                //         roomId_userId: {
                //         roomId: roomExist.id,
                //         userId: userInfo.userId
                //         }
                //     }
                // });

                allSockets.get(userInfo.slug)?.delete(socket);
                socketMapping.delete(socket);

                return socket.send(JSON.stringify({
                    type : "leave_room",
                    payload : {
                        msg : `${userInfo.name} left the room successfully`
                    }
                }))

            }


        } catch (error) {
            return socket.send(JSON.stringify({
                type : "error",
                payload : {
                    msg : `${error instanceof Error ? error.message : "something went wrong"}`
                }
            }))
            
        }
    })


    socket.on("close", () => {
        const userInfo = socketMapping.get(socket);

        if (!userInfo) return;

        const { slug, name } = userInfo;

        // 1. Remove this socket from the room
        const roomSockets = allSockets.get(slug);

        roomSockets?.delete(socket);
        socketMapping.delete(socket);

        // 3. If no users are left, delete the room
        if (roomSockets?.size === 0) {
            allSockets.delete(slug);
            return;
        }

        roomSockets?.forEach((s) => {
            if (s.readyState === WebSocket.OPEN) {
                s.send(JSON.stringify({
                    type: "leave_room",
                    payload: {
                        msg: `${name} left the room`,
                    },
                }));
            }
        });

        onlineUserBroadCast(slug);
        return;
    });

})