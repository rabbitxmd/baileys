import test from 'node:test';import assert from 'node:assert/strict';
import {getPairingCodePlatform as g} from '../src/Utils/companion-reg-client-utils.js';
test('known',()=>{assert.deepEqual(g(['Ubuntu','Chrome','22']),{id:'1',display:'Chrome (Ubuntu)'});assert.deepEqual(g(['Windows','Desktop','x']),{id:'8',display:'Desktop (Windows)'})});
test('custom name falls back',()=>{assert.deepEqual(g(['RabbitXMD','RabbitXMD','1']),{id:'1',display:'Chrome (Mac OS)'})});
test('android kept',()=>{const r=g(['Rabbit','Android','']);assert.equal(r.display,'Android (Rabbit)');assert.equal(r.id,'9')});
test('known browser custom os',()=>{assert.deepEqual(g(['Foo','Firefox','1']),{id:'3',display:'Firefox (Mac OS)'})});
