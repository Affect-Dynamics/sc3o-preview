export const templates = {
 blank:{name:'New pipeline',kind:'native',entry:'pep/main.pep',input:{value:1},files:{'pep/main.pep':'New pipeline\n\nIntake\n    value: integer\n\nCapability\n\nOuttake\n    value: integer\n','context/main.context':'Pipeline context\n\nFields\n    value: Initial input\n','contract/main.contract':'Pipeline contract\n\nRequire\n\nGuarantee\n'}},
 order: {name:'Order allocation',kind:'native',entry:'pep/order.pep',input:{requested:8,available:5,unit_price:250},files:{
 'pep/order.pep':`Order allocation\n\nIntake\n    requested: integer\n    available: integer\n    unit_price: integer\n\nCapability\n    allocation = allocation.pep(requested, available)\n    total = multiply.capability(allocation, unit_price)\n    remaining = subtract.capability(available, allocation)\n\nOuttake\n    allocation: integer\n    total: integer\n    remaining: integer\n`,
 'pep/allocation.pep':`Bounded allocation\n\nIntake\n    requested: integer\n    available: integer\n\nCapability\n    allocation = minimum.capability(requested, available)\n\nOuttake\n    allocation: integer\n`,
 'contract/order.contract':`Order fulfillment\n\nRequire\n    requested >= 0\n    available >= 0\n    unit_price >= 0\n\nGuarantee\n    allocation <= requested\n    allocation <= available\n    total = allocation * unit_price\n    remaining = available - allocation\n`,
 'contract/allocation.contract':`Allocation contract\n\nRequire\n    requested >= 0\n    available >= 0\n\nGuarantee\n    allocation = min(requested, available)\n`,
 'context/order.context':`Order quantities\n\nFields\n    requested: Requested item count\n    available: Available stock count\n    unit_price: Unit price in cents\n    allocation: Fulfillable items\n    total: Cost in cents\n    remaining: Remaining stock\n`,
 'context/allocation.context':`Allocation quantities\n\nFields\n    requested: Requested item count\n    available: Available stock count\n    allocation: Fulfillable items\n`}},
 transfer: {name:'Azure to BoxLite',kind:'transfer',entry:'pep/transfer.pep',input:{limit:1048576},files:{
 'pep/transfer.pep':`Verified blob transfer\n\nIntake\n    digest: text\n    size: integer\n    limit: integer\n\nCapability\n    sent = boxlite-delivery.capability(digest, size)\n\nOuttake\n    digest: text\n    size: integer\n`,
 'context/transfer.context':`Blob transfer context\n\nFields\n    digest: SHA-256 of the acquired bytes\n    size: Byte count\n    limit: Maximum permitted bytes\n`,
 'contract/transfer.contract':`Transfer admission\n\nRequire\n    size >= 0\n    limit >= 0\n    size <= limit\n\nGuarantee\n    size <= limit\n`,
 'capability/boxlite-delivery.capability':`Deliver verified bytes\n\nIntake\n    digest: text\n    size: integer\n\nImplementation\n    native: deliver\n    effect: true\n\nOuttake\n    sent: boolean\n`}}
};
templates.multi={...structuredClone(templates.order),name:'Multi-source order',input:{requested:8},intakeSources:{inventory:{kind:'json',text:'{"available":5}'},pricing:{kind:'csv',text:'unit_price\\n250'}},intakeBindings:{available:{kind:'inline',source:'inventory',pointer:'/available',convert:'strict'},unit_price:{kind:'inline',source:'pricing',pointer:'/0/unit_price',convert:'number'}}};
export function fresh(kind='order'){if(!Object.hasOwn(templates,kind))throw Error('Unknown template');return structuredClone(templates[kind]);}
