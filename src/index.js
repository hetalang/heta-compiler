/*
  Entry file for Node.js
  It does not use compiled templates
*/

const {
  Builder,
  Container,
  coreItems,
  ModuleSystem,
  HetaLevelError
} = require('./entry-common');

const { Logger, Transport, StdoutTransport, StringTransport, JSONTransport } = require('./logger');

const runAudit = require('./audit/run');

Builder._templates = require('./templates').templates;
Builder.prototype.audit = function(auditConfig) {
  runAudit(this, auditConfig);
  return this;
};

module.exports = {
  Builder,
  Container,
  coreItems,
  ModuleSystem,
  HetaLevelError,
  
  Logger,
  Transport,
  StdoutTransport,
  StringTransport,
  JSONTransport
};
